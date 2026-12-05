import * as RDC from 'react-dom/client';
import { html, toast, ToastHost, Button, InstallButton, Icon } from './ui.js';
import { Router, register, overlays } from './router.js';
import { isSetupComplete } from './store.js';

function Welcome({ navigate }) {
  const ready = isSetupComplete();
  return html`<main className="screen center stagger">
    <div className="hero-ico"><${Icon} n="camera" size=${40} sw=${1.6} /></div>
    <h1 className="h1">SnapCloud</h1>
    <p className="lead">Take photos and send them straight to your own Google Drive. Nothing is kept on this device.</p>
    <ul className="chips"><li>Native camera</li><li>Private by design</li><li>Works offline</li></ul>
    <div className="stack w-full">
      <${Button} icon=${ready ? 'camera' : 'arrow'} onClick=${() => navigate(ready ? 'camera' : 'setup')}>${ready ? 'Open camera' : 'Get started'}<//>
      <${InstallButton} />
      ${ready && html`<${Button} variant="ghost" icon="sliders" onClick=${() => navigate('settings')}>Settings<//>`}
    </div>
  </main>`;
}
register('welcome', Welcome);

const App = () => html`<div className="app">
  <${Router} />${overlays.map((O, i) => html`<${O} key=${i} />`)}<${ToastHost} />
</div>`;

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
addEventListener('offline', () => toast('You are offline. Uploads need a connection.', 'warn'));
addEventListener('online', () => toast('Back online', 'ok', 1800));

// Feature modules register their own screens/overlays when imported (added in later pastes).
for (const m of ['saving', 'setup', 'settings', 'camera', 'studio']) {
  try { await import('./' + m + '.js'); } catch (e) { console.warn('[SnapCloud] module not loaded:', m, e && e.message); }
}
(RDC.createRoot || RDC.default.createRoot)(document.getElementById('root')).render(html`<${App} />`);
