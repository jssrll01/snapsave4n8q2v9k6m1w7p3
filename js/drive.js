// Google Identity Services (token client) + Drive v3 REST. Scope: drive.file only. Token lives in memory only.
import * as store from './store.js';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink';
const MSG = {
  offline: 'You appear to be offline. Check your connection and retry.',
  popup_blocked: 'The Google sign-in popup was blocked. Allow popups for this site, then retry.',
  popup_closed: 'The sign-in window was closed before it finished. Please retry.',
  denied: 'Google denied access. Make sure your account is added as a test user, then retry.',
  auth: 'Your Google session expired. Please sign in again.',
  forbidden: 'Google refused access to this folder. Reconnect your account in Settings.',
  quota: 'Drive storage or a Google quota limit was reached. Free some space or wait, then retry.',
  rate: 'Google is rate-limiting requests. Wait a moment and retry.',
  api_disabled: 'The Google Drive API is not enabled in your Cloud project. Enable it, then retry.',
  notfound: 'The Drive folder was not found. Choose the folder again in Settings.',
  server: 'Google Drive had a temporary problem. Please retry.',
  config: 'No Google Client ID is saved yet.',
  gis: 'Could not load Google sign-in. Check your connection and retry.',
  unknown: 'Something went wrong. Please retry.'
};
export class DriveError extends Error { constructor(code, detail) { super(MSG[code] || MSG.unknown); this.code = code; this.detail = detail || ''; } }
export const friendly = e => (e instanceof DriveError ? e.message : (e && e.message) || MSG.unknown);

let gis = null, tc = null, tcId = '', token = null, exp = 0, pending = null, cur = null;
export const clearToken = () => { token = null; exp = 0; };
const loadGis = () => (window.google && google.accounts && google.accounts.oauth2) ? Promise.resolve() : (gis = gis || new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = res; s.onerror = () => { gis = null; s.remove(); rej(new DriveError('gis')); };
  document.head.appendChild(s);
}));
export const preload = () => loadGis().catch(() => {});
const settle = (k, v) => { const c = cur; cur = null; if (c) c[k](v); };

async function client() {
  const id = store.get('clientId');
  if (!id) throw new DriveError('config');
  await loadGis();
  if (!tc || tcId !== id) {
    tcId = id; clearToken();
    tc = google.accounts.oauth2.initTokenClient({
      client_id: id, scope: SCOPE,
      callback: r => {
        if (r.error) return settle('rej', r.error === 'access_denied' ? new DriveError('denied') : /interaction|login|immediate/.test(r.error) ? new DriveError('auth') : new DriveError('unknown', r.error));
        token = r.access_token; exp = Date.now() + (r.expires_in || 3600) * 1000; settle('res', token);
      },
      error_callback: e => settle('rej', new DriveError(e && e.type === 'popup_failed_to_open' ? 'popup_blocked' : e && e.type === 'popup_closed' ? 'popup_closed' : 'unknown', e && e.type))
    });
  }
  return tc;
}
// Returns a valid token, refreshing silently (prompt '') when expired.
export async function ensureToken(o = {}) {
  if (token && Date.now() < exp - 60000 && !o.force) return token;
  if (!navigator.onLine) throw new DriveError('offline');
  if (pending) return pending;
  const c = await client();
  if (pending) return pending;
  const hint = store.get('email');
  pending = new Promise((res, rej) => {
    cur = { res, rej };
    c.requestAccessToken({ prompt: o.prompt || '', ...(!o.prompt && hint ? { login_hint: hint } : {}) });
  }).finally(() => { pending = null; });
  return pending;
}
function httpErr(status, text) {
  let j = {}; try { j = JSON.parse(text).error || {}; } catch (e) {}
  const reason = (j.errors && j.errors[0] && j.errors[0].reason) || j.status || '', msg = j.message || '';
  if (!status) return new DriveError('offline');
  if (status === 401) return new DriveError('auth');
  if (status === 404) return new DriveError('notfound');
  if (/accessNotConfigured/i.test(reason) || /has not been used|is disabled/i.test(msg)) return new DriveError('api_disabled', msg);
  if (/quota/i.test(reason)) return new DriveError('quota', msg);
  if (status === 429 || /ratelimit|dailylimit/i.test(reason)) return new DriveError('rate', msg);
  if (status === 403) return new DriveError('forbidden', msg);
  if (status >= 500) return new DriveError('server', msg);
  return new DriveError('unknown', msg || 'HTTP ' + status);
}
async function api(url, opts = {}, retried) {
  const t = await ensureToken();
  let r;
  try { r = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + t } }); } catch (e) { throw new DriveError('offline'); }
  if (r.status === 401 && !retried) { clearToken(); return api(url, opts, true); }
  if (!r.ok) throw httpErr(r.status, await r.text());
  return r.json();
}
export const getUserEmail = async () => { const j = await api(`${API}/about?fields=user(emailAddress)`); return (j.user && j.user.emailAddress) || ''; };
export async function signIn() {
  await ensureToken({ prompt: 'select_account', force: true });
  const email = await getUserEmail(); store.set({ email }); return email;
}
const esc = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
export async function findOrCreateFolder(name) {
  name = (name || '').trim() || 'SnapCloud';
  const q = `mimeType='application/vnd.google-apps.folder' and name='${esc(name)}' and trashed=false`;
  const l = await api(`${API}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1&spaces=drive`);
  if (l.files && l.files[0]) return { id: l.files[0].id, name: l.files[0].name, created: false };
  const c = await api(`${API}/files?fields=id,name`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' }) });
  return { id: c.id, name: c.name, created: true };
}
export async function verifyFolder(id = store.get('folderId')) {
  if (!id) throw new DriveError('notfound');
  const f = await api(`${API}/files/${encodeURIComponent(id)}?fields=id,name,trashed`);
  if (f.trashed) throw new DriveError('notfound');
  return f;
}
// Multipart upload with a real progress callback: onProgress(loadedBytes, totalBytes)
export function uploadBlob(blob, name, onProgress, retried) {
  return ensureToken().then(t => new Promise((resolve, reject) => {
    const folder = store.get('folderId'), b = 'sc' + Math.random().toString(36).slice(2);
    const meta = JSON.stringify({ name, ...(folder ? { parents: [folder] } : {}) });
    const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${b}--`]);
    const x = new XMLHttpRequest();
    x.open('POST', UPLOAD);
    x.setRequestHeader('Authorization', 'Bearer ' + t);
    x.setRequestHeader('Content-Type', 'multipart/related; boundary=' + b);
    x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total); };
    x.onerror = x.ontimeout = () => reject(new DriveError('offline'));
    x.onabort = () => reject(new DriveError('unknown', 'aborted'));
    x.onload = () => {
      if (x.status >= 200 && x.status < 300) { try { resolve(JSON.parse(x.responseText)); } catch (e) { resolve({}); } }
      else if (x.status === 401 && !retried) { clearToken(); uploadBlob(blob, name, onProgress, true).then(resolve, reject); }
      else reject(httpErr(x.status, x.responseText));
    };
    x.send(body);
  }));
}
export async function switchAccount() {
  clearToken(); const email = await signIn();
  try { await verifyFolder(); } catch (e) { const f = await findOrCreateFolder(store.get('folderName')); store.set({ folderId: f.id, folderName: f.name }); }
  return email;
}
export async function signOut() {
  const t = token; clearToken();
  try { if (t && window.google && google.accounts) await Promise.race([new Promise(r => google.accounts.oauth2.revoke(t, r)), new Promise(r => setTimeout(r, 2000))]); } catch (e) {}
  store.set({ email: '', folderId: '', setupDone: false });
}
