// Settings only (localStorage). Photos live in memory and are never persisted.
const KEY = 'snapcloud.settings';
const DEFAULTS = { clientId: '', folderId: '', folderName: 'SnapCloud', email: '', setupDone: false,
  ratio: '4:3', grid: '3x3', gridRows: 3, gridCols: 3, gridColor: '#ffffff', gridOpacity: 0.6,
  timer: 0, mute: false, mirrorSave: false, facing: 'environment' };
let state = { ...DEFAULTS };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const subs = new Set();
const emit = () => subs.forEach(f => f(state));
export const get = k => (k ? state[k] : { ...state });
export function set(patch) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
  emit();
}
export function resetAll() {
  state = { ...DEFAULTS };
  try { localStorage.removeItem(KEY); } catch (e) {}
  emit();
}
export const subscribe = f => (subs.add(f), () => subs.delete(f));
export const isSetupComplete = () => !!(state.setupDone && state.clientId && state.folderId);

// ---- in-memory photo session ----
let photos = [], pid = 0;
const psubs = new Set();
const pemit = () => psubs.forEach(f => f(photos));
export const getPhotos = () => photos;
export const onPhotos = f => (psubs.add(f), () => psubs.delete(f));
export function addPhoto(p) { const x = { id: ++pid, ts: Date.now(), ...p }; photos = [...photos, x]; pemit(); return x; }
function free(p) { if (p.url) URL.revokeObjectURL(p.url); if (p.canvas) { p.canvas.width = p.canvas.height = 0; } p.blob = null; }
export function removePhoto(id) { photos.filter(p => p.id === id).forEach(free); photos = photos.filter(p => p.id !== id); pemit(); }
export function clearPhotos() { photos.forEach(free); photos = []; pemit(); }
