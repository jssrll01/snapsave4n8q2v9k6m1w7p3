import { html, useState, useEffect, Icon, Button, Dots, toast } from './ui.js';
import { register, navigate } from './router.js';
import * as store from './store.js';
import * as drive from './drive.js';

export const CLIENT_RE = /^\d{6,}-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i;
let startAt = null;
export const openSetupAt = n => { startAt = n; navigate('setup'); };
export const ErrBox = ({ err, onRetry }) => html`<div className="errbox" role="alert"><p>${drive.friendly(err)}</p>${onRetry && html`<${Button} variant="soft" icon="retry" onClick=${onRetry}>Retry<//>`}</div>`;
const Hero = ({ n = 'cloud' }) => html`<div className="hero-ico"><${Icon} n=${n} size=${40} sw=${1.6} /></div>`;
const Ill = ({ d }) => html`<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${d} /></svg>`;
const GUIDE = [
  { d: 'M3 7h7l2 2h9v10H3z M12 12v5M9.5 14.5h5', t: 'Create a Cloud project', s: 'Name it anything, for example "SnapCloud".', u: 'https://console.cloud.google.com/projectcreate' },
  { d: 'M9 3v5M15 3v5M7 8h10v4a5 5 0 01-10 0z M12 17v4', t: 'Enable the Google Drive API', s: 'APIs & Services → Library → Google Drive API → Enable.', u: 'https://console.cloud.google.com/apis/library/drive.googleapis.com' },
  { d: 'M12 12a4 4 0 100-8 4 4 0 000 8z M4 21c0-4 4-6 8-6s8 2 8 6', t: 'Consent screen + test user', s: 'Choose External, then add your own Google email under Test users.', u: 'https://console.cloud.google.com/apis/credentials/consent' },
  { d: 'M15 9a4 4 0 11-4 4l-7 7v-3h3v-3h3', t: 'Create an OAuth Client ID', s: 'Credentials → Create credentials → OAuth client ID → Web application.', u: 'https://console.cloud.google.com/apis/credentials' },
  { d: 'M12 21a9 9 0 100-18 9 9 0 000 18z M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', t: 'Add this site as an origin', s: 'Under Authorized JavaScript origins, add the origin shown below.' }
];
const S0 = ({ go }) => html`<div className="stack center stagger"><${Hero} /><h1 className="h2">Connect your Google Drive</h1>
  <p className="lead">One-time setup, about five minutes. You create your own free Google Cloud app, so photos go only to your Drive.</p>
  <${Button} icon="arrow" onClick=${() => go(1)}>Start setup<//></div>`;
function S1({ go }) {
  const copy = async () => { try { await navigator.clipboard.writeText(location.origin); toast('Origin copied', 'ok', 1500); } catch (e) { toast('Select the field and copy it manually'); } };
  return html`<div className="stack stagger"><h2 className="h2">Create your Google app</h2>
    <ol className="guide">${GUIDE.map((g, i) => html`<li key=${i} className="g-item"><span className="g-ill"><${Ill} d=${g.d} /></span>
      <div><b>${i + 1}. ${g.t}</b><p className="small muted">${g.s}</p>${g.u && html`<a className="g-link" href=${g.u} target="_blank" rel="noopener noreferrer">Open page ↗</a>`}</div></li>`)}</ol>
    <div className="stack"><span className="label">Authorized JavaScript origin for this site</span>
      <div className="row"><input className="input" readOnly value=${location.origin} aria-label="Origin to authorize" onFocus=${e => e.target.select()} /><${Button} variant="soft" icon="copy" label="Copy origin" onClick=${copy} /></div></div>
    <${Button} icon="arrow" onClick=${() => go(2)}>I have my Client ID<//></div>`;
}
function S2({ go }) {
  const [v, setV] = useState(store.get('clientId')), t = v.trim(), ok = CLIENT_RE.test(t), bad = t && !ok;
  const next = () => { if (!ok) return; if (t !== store.get('clientId')) { drive.clearToken(); store.set({ clientId: t, email: '', folderId: '', setupDone: false }); } go(3); };
  return html`<div className="stack stagger"><h2 className="h2">Paste your Client ID</h2><p className="muted">It looks like 123456-abc.apps.googleusercontent.com</p>
    <input className="input" value=${v} placeholder="Client ID" aria-label="Google Client ID" aria-invalid=${!!bad} autoCapitalize="off" autoCorrect="off" spellCheck=${false}
      onInput=${e => setV(e.target.value)} onKeyDown=${e => e.key === 'Enter' && next()} />
    ${bad && html`<p className="small" style=${{ color: 'var(--err)' }} role="alert">That doesn't look like a Client ID. It must end with .apps.googleusercontent.com</p>`}
    <${Button} icon="arrow" disabled=${!ok} onClick=${next}>Continue<//></div>`;
}
function S3({ go }) {
  const [email, setEmail] = useState(''), [st, setSt] = useState({ busy: false, err: null });
  const run = async () => { setSt({ busy: true, err: null }); try { setEmail(await drive.signIn()); setSt({ busy: false, err: null }); } catch (e) { setSt({ busy: false, err: e }); } };
  return html`<div className="stack center stagger"><${Hero} /><h2 className="h2">Sign in with Google</h2>
    <p className="lead">A Google popup asks permission to manage only the files SnapCloud creates.</p>
    ${email && html`<div className="chip-ok"><${Icon} n="check" size=${16} /> ${email}</div>`}
    ${st.err && html`<${ErrBox} err=${st.err} onRetry=${run} />`}
    <div className="stack w-full">${email
      ? html`<${Button} icon="arrow" onClick=${() => go(4)}>Continue<//><${Button} variant="ghost" onClick=${run} disabled=${st.busy}>Use another account<//>`
      : html`<${Button} icon="cloud" onClick=${run} disabled=${st.busy}>${st.busy ? html`<span className="spin" />` : 'Sign in with Google'}<//>`}</div></div>`;
}
function S4({ go }) {
  const [name, setName] = useState(store.get('folderName') || 'SnapCloud'), [st, setSt] = useState({ busy: false, err: null });
  const run = async () => {
    setSt({ busy: true, err: null });
    try { const f = await drive.findOrCreateFolder(name); store.set({ folderName: f.name, folderId: f.id, setupDone: true }); go(5); }
    catch (e) { setSt({ busy: false, err: e }); }
  };
  return html`<div className="stack stagger"><h2 className="h2">Choose a Drive folder</h2>
    <p className="muted">SnapCloud finds or creates this folder in your Drive and saves only its ID on this device.</p>
    <input className="input" value=${name} maxLength=${100} aria-label="Drive folder name" onInput=${e => setName(e.target.value)} />
    ${st.err && html`<${ErrBox} err=${st.err} onRetry=${run} />`}
    <${Button} icon="cloud" disabled=${st.busy || !name.trim()} onClick=${run}>${st.busy ? html`<span className="spin" />` : 'Find or create folder'}<//></div>`;
}
const S5 = () => html`<div className="stack center stagger">
  <svg className="ok-draw" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="34" /><path d="M24 41l11 11 21-23" /></svg>
  <h2 className="h2">You're all set</h2><p className="lead">Connected as ${store.get('email')}. Photos will save to "${store.get('folderName')}".</p>
  <${Button} icon="camera" onClick=${() => navigate('camera')}>Open camera<//></div>`;
const STEPS = [S0, S1, S2, S3, S4, S5], N = STEPS.length;
function Setup() {
  const [step, setStep] = useState(() => { const s = startAt != null ? startAt : (store.get('clientId') ? 3 : 0); startAt = null; return s; });
  const [dir, setDir] = useState(1);
  const go = n => { setDir(n >= step ? 1 : -1); setStep(n); };
  useEffect(() => { drive.preload(); }, []);
  const C = STEPS[step];
  return html`<main className="screen wiz"><header className="wiz-head">
    ${step > 0 && step < N - 1 ? html`<${Button} variant="ghost" icon="back" label="Back" onClick=${() => go(step - 1)} />` : html`<span className="wiz-sp" />`}
    <${Dots} n=${N} i=${step} /><span className="wiz-sp" /></header>
    <div key=${step} className=${'wiz-body' + (dir < 0 ? ' rev' : '')}><${C} go=${go} /></div></main>`;
}
register('setup', Setup);
