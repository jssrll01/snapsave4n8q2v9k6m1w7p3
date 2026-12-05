import { html, useState, useEffect, Icon, Button, InstallButton, toast } from './ui.js';
import { register, navigate } from './router.js';
import * as store from './store.js';
import * as drive from './drive.js';
import { openSetupAt, CLIENT_RE, ErrBox } from './setup.js';

function Settings() {
  const [s, setS] = useState(store.get()), [busy, setBusy] = useState(''), [err, setErr] = useState(null);
  const [cid, setCid] = useState(s.clientId), [fn, setFn] = useState(s.folderName), [tests, setTests] = useState(null), [arm, setArm] = useState(false);
  useEffect(() => store.subscribe(setS), []);
  const run = (k, f) => async () => { setBusy(k); setErr(null); try { await f(); } catch (e) { setErr(e); } setBusy(''); };
  const swap = run('sw', async () => toast('Connected as ' + await drive.switchAccount(), 'ok'));
  const out = run('out', async () => { await drive.signOut(); toast('Signed out'); navigate('setup'); });
  const saveId = run('id', async () => {
    const t = cid.trim();
    if (!CLIENT_RE.test(t)) throw new Error('That is not a valid Client ID.');
    if (t === s.clientId) return toast('Client ID unchanged');
    drive.clearToken(); store.set({ clientId: t, email: '', folderId: '', setupDone: false }); openSetupAt(3);
  });
  const saveFolder = run('fo', async () => { const f = await drive.findOrCreateFolder(fn); store.set({ folderId: f.id, folderName: f.name }); toast(f.created ? 'Folder created' : 'Folder found', 'ok'); });
  const test = run('test', async () => {
    const T = [['Google sign-in', () => drive.ensureToken()], ['Account', () => drive.getUserEmail()], ['Drive folder', async () => (await drive.verifyFolder()).name]];
    const o = T.map(x => ({ n: x[0], s: 'wait', v: '' })); setTests([...o]);
    for (let i = 0; i < T.length; i++) {
      o[i].s = 'run'; setTests([...o]);
      try { const v = await T[i][1](); o[i] = { ...o[i], s: 'ok', v: typeof v === 'string' ? v : '' }; }
      catch (e) { o[i] = { ...o[i], s: 'fail', v: drive.friendly(e) }; setTests([...o]); return; }
      setTests([...o]);
    }
  });
  const reset = async () => {
    if (!arm) { setArm(true); setTimeout(() => setArm(false), 4000); return; }
    await drive.signOut(); store.resetAll(); store.clearPhotos(); toast('Everything was reset'); navigate('welcome');
  };
  return html`<main className="screen stagger">
    <header className="row"><${Button} variant="ghost" icon="back" label="Back" onClick=${() => navigate(store.isSetupComplete() ? 'camera' : 'welcome')} /><h1 className="h2 grow">Settings</h1></header>
    ${err && html`<${ErrBox} err=${err} />`}
    <section className="card set-card"><span className="label">Account</span><b>${s.email || 'Not connected'}</b>
      <div className="row"><${Button} variant="soft" disabled=${!!busy} onClick=${swap}>${busy === 'sw' ? html`<span className="spin" />` : 'Switch account'}<//><${Button} variant="ghost" disabled=${!!busy} onClick=${out}>Sign out<//></div></section>
    <section className="card set-card"><span className="label">Google Client ID</span>
      <input className="input" value=${cid} aria-label="Google Client ID" autoCapitalize="off" spellCheck=${false} onInput=${e => setCid(e.target.value)} />
      <${Button} variant="soft" disabled=${!!busy} onClick=${saveId}>Save and reconnect<//></section>
    <section className="card set-card"><span className="label">Drive folder</span>
      <input className="input" value=${fn} maxLength=${100} aria-label="Drive folder name" onInput=${e => setFn(e.target.value)} />
      <${Button} variant="soft" disabled=${!!busy || !fn.trim()} onClick=${saveFolder}>${busy === 'fo' ? html`<span className="spin" />` : 'Find or create folder'}<//>
      ${s.folderId && html`<a className="g-link" href=${'https://drive.google.com/drive/folders/' + s.folderId} target="_blank" rel="noopener noreferrer">Open folder in Drive ↗</a>`}</section>
    <section className="card set-card"><span className="label">Connection test</span>
      ${tests && html`<ul className="tests">${tests.map((t, i) => html`<li key=${i} className=${'t-' + t.s}>${t.s === 'run' ? html`<span className="spin" />` : t.s === 'wait' ? '•' : html`<${Icon} n=${t.s === 'ok' ? 'check' : 'x'} size=${16} />`}<span>${t.n}${t.v ? ' · ' + t.v : ''}</span></li>`)}</ul>`}
      <${Button} variant="soft" icon="retry" disabled=${!!busy} onClick=${test}>${tests ? 'Run again' : 'Run test'}<//></section>
    <${InstallButton} variant="ghost" />
    <${Button} variant="danger" icon="trash" onClick=${reset}>${arm ? 'Tap again to confirm reset' : 'Reset everything'}<//>
  </main>`;
}
register('settings', Settings);
