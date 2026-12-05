// Pure image pipeline: geometry -> color -> sharpen/vignette/grain -> frame. One code path for preview and export.
export const RATIOS = [['1:1', 1], ['4:3', 4 / 3], ['3:4', 3 / 4], ['16:9', 16 / 9], ['9:16', 9 / 16], ['3:2', 1.5], ['Free', 0]];
export const DEF = { bri: 0, con: 0, sat: 0, exp: 0, hi: 0, sh: 0, warm: 0, tint: 0, vib: 0, sharp: 0, vig: 0, grain: 0, fade: 0, hue: 0, bw: false, rot: 0, flip: false, ratio: 'Free', frame: 'none' };
// [key, label, min, max, group] group: a = Adjust tab, c = Color tab
export const SLIDERS = [['exp', 'Exposure', -100, 100, 'a'], ['bri', 'Brightness', -100, 100, 'a'], ['con', 'Contrast', -100, 100, 'a'], ['hi', 'Highlights', -100, 100, 'a'],
  ['sh', 'Shadows', -100, 100, 'a'], ['fade', 'Fade', 0, 100, 'a'], ['sharp', 'Sharpness', 0, 100, 'a'], ['vig', 'Vignette', 0, 100, 'a'], ['grain', 'Grain', 0, 100, 'a'],
  ['sat', 'Saturation', -100, 100, 'c'], ['vib', 'Vibrance', -100, 100, 'c'], ['warm', 'Warmth', -100, 100, 'c'], ['tint', 'Tint', -100, 100, 'c'], ['hue', 'Hue rotate', -180, 180, 'c']];
export const LOOKS = [
  ['Natural', { con: 6, sat: 6, vib: 12, sharp: 15 }],
  ['Clean', { bri: 8, con: 8, exp: 6, sh: 20, hi: -10, sat: -4, sharp: 25, warm: -3 }],
  ['Warm', { warm: 35, tint: 6, sat: 8, con: 6, fade: 6, exp: 4 }],
  ['Cool', { warm: -35, tint: -4, sat: 2, con: 8, sh: 8 }],
  ['Moody', { exp: -14, con: 22, sat: -18, hi: -20, sh: -6, warm: -10, vig: 35, fade: 12, grain: 12 }],
  ['Mono', { bw: true, con: 20, hi: -8, sh: 12, grain: 15, sharp: 15, vig: 20 }]
];
export const applyLook = (p, look) => ({ ...DEF, ...look, rot: p.rot, flip: p.flip, ratio: p.ratio, frame: p.frame });
export const same = (a, b) => Object.keys(DEF).every(k => a[k] === b[k]);
export const ratioVal = k => { const m = /^(\d+):(\d+)$/.exec(k || ''); return m ? m[1] / m[2] : 0; };
export const turnRatio = k => ({ '4:3': '3:4', '3:4': '4:3', '16:9': '9:16', '9:16': '16:9', '3:2': '2:3', '2:3': '3:2' }[k] || k);
export const release = c => { if (c) c.width = c.height = 0; };
export function fileName(type = 'image/jpeg', d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return `snapcloud_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.${type === 'image/png' ? 'png' : 'jpg'}`;
}
// Decode once; keep a 1600px proxy so live preview never redraws the full-size bitmap.
export async function load(blob) {
  let img;
  try { img = await createImageBitmap(blob); }
  catch (e) {
    const u = URL.createObjectURL(blob);
    try { img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('decode')); i.src = u; }); }
    finally { URL.revokeObjectURL(u); }
  }
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, 1600 / Math.max(w, h));
  let px = null;
  if (k < 1) { px = document.createElement('canvas'); px.width = Math.round(w * k); px.height = Math.round(h * k); const c = px.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, px.width, px.height); }
  return { img, w, h, px, close() { if (img.close) img.close(); if (px) px.width = px.height = 0; } };
}
function draw(src, p, maxSide) {
  const useP = src.px && maxSide <= 1600, S = useP ? src.px : src.img, sw = useP ? src.px.width : src.w, sh = useP ? src.px.height : src.h;
  const odd = p.rot % 2, rw = odd ? sh : sw, rh = odd ? sw : sh, r = ratioVal(p.ratio);
  let cw = rw, ch = rh;
  if (r) { if (rw / rh > r) cw = rh * r; else ch = rw / r; }
  const k = Math.min(1, maxSide / Math.max(cw, ch)), w = Math.max(1, Math.round(cw * k)), h = Math.max(1, Math.round(ch * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.translate(w / 2, h / 2); if (p.flip) x.scale(-1, 1); x.rotate(p.rot * Math.PI / 2); x.scale(k, k);
  x.drawImage(S, -sw / 2, -sh / 2, sw, sh);
  return c;
}
const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
const nz = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 - 0.5; };
function blur(a, w, h, r) { // separable box blur, edge-clamped
  const t = new Uint8ClampedArray(a.length), o = new Uint8ClampedArray(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w; let s = 0;
    for (let k = -r; k <= r; k++) s += a[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) { t[row + x] = s / n; s += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += t[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; }
  }
  return o;
}
function process(c, p) {
  const w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true }), im = x.getImageData(0, 0, w, h), d = im.data, N = w * h;
  const n = k => (p[k] || 0) / 100;
  const B = n('bri') * .25, C = 1 + n('con') * .8, S = 1 + n('sat'), E = Math.pow(2, n('exp') * 1.2), HI = n('hi') * .35, SH = n('sh') * .35;
  const W = n('warm') * .12, T = n('tint') * .08, V = n('vib'), F = n('fade'), bw = p.bw;
  const a = (p.hue || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  const M = p.hue ? [.213 + co * .787 - si * .213, .715 - co * .715 - si * .715, .072 - co * .072 + si * .928, .213 - co * .213 + si * .143, .715 + co * .285 + si * .14,
    .072 - co * .072 - si * .283, .213 - co * .213 - si * .787, .715 - co * .715 + si * .715, .072 + co * .928 + si * .072] : null;
  const L8 = new Uint8ClampedArray(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    let r = d[j] / 255 * E + B, g = d[j + 1] / 255 * E + B, b = d[j + 2] / 255 * E + B;
    r = (r - .5) * C + .5; g = (g - .5) * C + .5; b = (b - .5) * C + .5;
    let l = clamp(.2126 * r + .7152 * g + .0722 * b);
    const lift = SH * (1 - l) * (1 - l) + HI * l * l;
    r += lift + W + T * .5; g += lift - T; b += lift - W + T * .5;
    l = .2126 * r + .7152 * g + .0722 * b;
    const f = Math.max(0, S + V * (1 - Math.min(1, Math.max(r, g, b) - Math.min(r, g, b))));
    r = l + (r - l) * f; g = l + (g - l) * f; b = l + (b - l) * f;
    if (M) { const R = M[0] * r + M[1] * g + M[2] * b, G = M[3] * r + M[4] * g + M[5] * b; b = M[6] * r + M[7] * g + M[8] * b; r = R; g = G; }
    if (bw) { l = .2126 * r + .7152 * g + .0722 * b; r = g = b = l; }
    if (F) { r = r * (1 - F * .2) + F * .1; g = g * (1 - F * .2) + F * .1; b = b * (1 - F * .2) + F * .1; }
    d[j] = r * 255; d[j + 1] = g * 255; d[j + 2] = b * 255;
    L8[i] = .2126 * d[j] + .7152 * d[j + 1] + .0722 * d[j + 2];
  }
  const A = n('sharp') * 1.6, GV = n('grain') * 56, VG = n('vig') * .85;
  if (A || GV || VG) {
    const rad = Math.max(1, Math.round(Math.max(w, h) / 700)), BL = A ? blur(L8, w, h, rad) : null;
    const gs = Math.max(1, Math.round(Math.max(w, h) / 800)), cx = w / 2, cy = h / 2, mr = Math.sqrt(cx * cx + cy * cy);
    for (let y = 0, i = 0; y < h; y++) {
      for (let xx = 0; xx < w; xx++, i++) {
        const j = i * 4; let m = 1, add = 0;
        if (A) add = A * (L8[i] - BL[i]);
        if (VG) { const dx = xx - cx, dy = y - cy; let t = (Math.sqrt(dx * dx + dy * dy) / mr - .35) / .75; t = t < 0 ? 0 : t > 1 ? 1 : t; m = 1 - VG * t * t * (3 - 2 * t); }
        if (GV) add += nz((xx / gs) | 0, (y / gs) | 0) * GV * (1 - Math.abs(L8[i] / 255 - .5) * 1.2);
        d[j] = d[j] * m + add; d[j + 1] = d[j + 1] * m + add; d[j + 2] = d[j + 2] * m + add;
      }
    }
  }
  x.putImageData(im, 0, 0);
  return c;
}
function frame(c, p) {
  if (p.frame !== 'polaroid') return c;
  const m = Math.min(c.width, c.height), b = Math.round(m * .055), bb = Math.round(m * .2), o = document.createElement('canvas');
  o.width = c.width + 2 * b; o.height = c.height + b + bb;
  const x = o.getContext('2d'); x.fillStyle = '#fbfaf6'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, b, b);
  release(c); return o;
}
// Returns a new canvas (caller must release it). maxSide = longest edge in px of the picture area.
export const render = (src, p, maxSide = 1200) => frame(process(draw(src, p, maxSide), p), p);
export async function toBlob(src, p, { type = 'image/jpeg', quality = 0.92, maxSide = 6000 } = {}) {
  const c = render(src, p, maxSide);
  try { return await new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('encode failed'))), type, type === 'image/png' ? undefined : quality)); }
  finally { release(c); }
}
