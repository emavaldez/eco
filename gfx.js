/* =========================================================
   ECO — motor gráfico realista
   Texturas procedurales, materiales PBR, cielo físico con nubes,
   agua con reflejos, pasto 3D con viento, vegetación, edificios,
   personajes articulados, efectos y posprocesado.
   ========================================================= */
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SU from 'three/addons/utils/SkeletonUtils.js';
import { WORLD, terrainH, terrainNormalY, splatAt, fbm2, clamp, lerp, smooth } from './terrain.js';

/* ---------- renderer, escena, cámara ---------- */
export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.5;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 6500);
const FOG_BASE = new THREE.Color(1.62, 1.82, 2.12), FOG_STORM = new THREE.Color(0.42, 0.2, 0.7);
scene.fog = new THREE.FogExp2(FOG_BASE.clone(), 0.0011);
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 27), THREE.MathUtils.degToRad(228));

export const sun = new THREE.DirectionalLight(0xffe4c0, 6.6);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 1, far: 620 });
sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.045;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x56653f, 0.6); scene.add(hemi);
export function followSun(p) {
  const tx = Math.round(p.x * 2) / 2, tz = Math.round(p.z * 2) / 2;
  sun.position.set(tx + SUN_DIR.x * 240, p.y + SUN_DIR.y * 240, tz + SUN_DIR.z * 240);
  sun.target.position.set(tx, p.y, tz);
}

/* ---------- utilidades de geometría ---------- */
const _c = new THREE.Color(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export const mtx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
function prep(geo, matrix, color) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  _c.set(color ?? 0xffffff);
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3));
  g.morphAttributes = {}; g.clearGroups();
  return g;
}
function worldUV(g, s) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    if (ny >= nx && ny >= nz) uv.setXY(i, p.getX(i) * s, p.getZ(i) * s);
    else if (nx >= nz) uv.setXY(i, p.getZ(i) * s, p.getY(i) * s);
    else uv.setXY(i, p.getX(i) * s, p.getY(i) * s);
  }
}
export function mergeColored(list) { return mergeGeometries(list.map((it) => prep(it[0], it[1], it[2])), false); }

/* lotes estáticos: muchas piezas, una sola llamada de dibujo; se pueden ocultar por partes */
/* lote de geometría estática, partido en celdas para que la cámara y las sombras descarten lo que no ven */
const CHUNK = window.__CHUNK || 180;
const farCull = [], lodCull = [];
export const TREE_CELL = 90;
export class Batch {
  constructor(material, { cast = true, recv = true, uv = 0, far = 0, chunk = CHUNK, lod = '', fc = true } = {}) { this.material = material; this.cast = cast; this.recv = recv; this.uv = uv; this.far = far; this.cs = chunk; this.lod = lod; this.fc = fc; this.chunks = new Map(); this.meshes = []; this.mesh = null; }
  add(geo, matrix, color, uv = this.uv, at = null) {
    const g = prep(geo, matrix, color);
    if (uv) worldUV(g, uv);
    g.computeBoundingBox(); const bb = g.boundingBox, cs = this.cs;
    const ix = Math.floor((at ? at.x : (bb.min.x + bb.max.x) / 2) / cs), iz = Math.floor((at ? at.z : (bb.min.z + bb.max.z) / 2) / cs), k = ix * 1000 + iz;
    let ch = this.chunks.get(k); if (!ch) this.chunks.set(k, (ch = { geos: [], n: 0, mesh: null, cx: (ix + 0.5) * cs, cz: (iz + 0.5) * cs }));
    const r = { b: this, k, s: ch.n, c: g.attributes.position.count };
    ch.n += r.c; ch.geos.push(g); return r;
  }
  build(parent) {
    for (const ch of this.chunks.values()) {
      if (!ch.geos.length) continue;
      const geo = mergeGeometries(ch.geos, false);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, this.material);
      m.castShadow = this.cast; m.receiveShadow = this.recv; m.matrixAutoUpdate = false;
      parent.add(m); ch.mesh = m; ch.geos = []; this.meshes.push(m); m.frustumCulled = this.fc;
      if (this.far) { m.userData.far = this.far; farCull.push(m); }
      if (this.lod) { m.userData.cx = ch.cx; m.userData.cz = ch.cz; lodCull.push(m); }
    }
    this.mesh = this.meshes[0] || null;
  }
  hide(r) {
    const ch = this.chunks.get(r.k); if (!ch || !ch.mesh) return;
    const p = ch.mesh.geometry.attributes.position;
    for (let i = r.s; i < r.s + r.c; i++) p.setXYZ(i, 0, -800, 0);
    p.addUpdateRange(r.s * 3, r.c * 3); p.needsUpdate = true;
  }
  dispose() { for (const m of this.meshes) { m.geometry.dispose(); const i = farCull.indexOf(m); if (i >= 0) farCull.splice(i, 1); const j = lodCull.indexOf(m); if (j >= 0) lodCull.splice(j, 1); } }
  get verts() { return this.meshes.reduce((a, m) => a + m.geometry.attributes.position.count, 0); }
}

/* ---------- ruido para texturas (periódico, se repite sin costuras) ---------- */
let SEED = 20261128;
const rng = () => { SEED = (SEED * 16807) % 2147483647; return (SEED - 1) / 2147483646; };
const PERM = new Uint8Array(512);
{ const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
function grad(h, x, y) { switch (h & 7) { case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y; case 4: return x; case 5: return -x; case 6: return y; default: return -y; } }
function pn(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const n00 = grad(PERM[PERM[x0] + y0], xf, yf), n10 = grad(PERM[PERM[x1] + y0], xf - 1, yf);
  const n01 = grad(PERM[PERM[x0] + y1], xf, yf - 1), n11 = grad(PERM[PERM[x1] + y1], xf - 1, yf - 1);
  const a = n00 + (n10 - n00) * u, b = n01 + (n11 - n01) * u;
  return (a + (b - a) * v) * 0.7;
}
function fbm(x, y, px, py, oct = 4, gain = 0.5) { let s = 0, a = 1, n = 0, f = 1; for (let i = 0; i < oct; i++) { s += a * pn(x * f, y * f, px * f, py * f); n += a; a *= gain; f *= 2; } return s / n; }
function ridged(x, y, p, oct) { let s = 0, a = 0.5, n = 0, f = 1; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(pn(x * f, y * f, p * f, p * f) * 1.4)); n += a; a *= 0.5; f *= 2; } return s / n; }
let W1 = 0, W2 = 0, WID = 0;
function worley(p) {
  const pts = new Float32Array(p * p * 2); for (let i = 0; i < pts.length; i++) pts[i] = rng();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); W1 = 9; W2 = 9;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy, wx = ((cx % p) + p) % p, wy = ((cy % p) + p) % p, k = (wy * p + wx) * 2;
      const ex = cx + pts[k] - x, ey = cy + pts[k + 1] - y, d = Math.sqrt(ex * ex + ey * ey);
      if (d < W1) { W2 = W1; W1 = d; WID = wy * p + wx; } else if (d < W2) W2 = d;
    }
  };
}
const h1 = (n) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s); };

function canvasTex(w, h, rgb, A, srgb) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  for (let i = 0, n = w * h; i < n; i++) {
    d[i * 4] = clamp(rgb[i * 3] * 255, 0, 255); d[i * 4 + 1] = clamp(rgb[i * 3 + 1] * 255, 0, 255); d[i * 4 + 2] = clamp(rgb[i * 3 + 2] * 255, 0, 255);
    d[i * 4 + 3] = A ? clamp(A[i] * 255, 0, 255) : 255;
  }
  x.putImageData(img, 0, 0);
  return texOf(cv, srgb);
}
function texOf(cv, srgb) {
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = ANISO;
  return t;
}
function normalFromH(size, H, s) {
  const out = new Float32Array(size * size * 3);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const L = H[j * size + ((i - 1 + size) % size)], R = H[j * size + ((i + 1) % size)];
    const U = H[((j - 1 + size) % size) * size + i], D = H[((j + 1) % size) * size + i];
    let nx = (L - R) * s, ny = (D - U) * s; const l = Math.hypot(nx, ny, 1);
    const k = (j * size + i) * 3; out[k] = (nx / l) * 0.5 + 0.5; out[k + 1] = (ny / l) * 0.5 + 0.5; out[k + 2] = (1 / l) * 0.5 + 0.5;
  }
  return out;
}
function genTex(size, fn, nstr = 0) {
  const N = size * size, col = new Float32Array(N * 3), H = new Float32Array(N), o = { r: 0, g: 0, b: 0, h: 0 };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    fn(i / size, j / size, o); const k = j * size + i;
    col[k * 3] = o.r; col[k * 3 + 1] = o.g; col[k * 3 + 2] = o.b; H[k] = o.h;
  }
  return { map: canvasTex(size, size, col, null, true), nmap: nstr ? canvasTex(size, size, normalFromH(size, H, nstr), null, false) : null };
}

/* ---------- texturas ---------- */
export const T = {};
const TEX_STEPS = [
  ['grass', () => genTex(512, (u, v, o) => {
    const n1 = fbm(u * 6, v * 6, 6, 6, 5), n2 = fbm(u * 48, v * 48, 48, 48, 3), dry = smooth(0.05, 0.3, fbm(u * 3, v * 3, 3, 3, 4));
    const t = clamp(0.5 + n1 * 1.1 + n2 * 0.5, 0, 1);
    let r = lerp(0.14, 0.31, t), g = lerp(0.25, 0.43, t), b = lerp(0.07, 0.12, t);
    r = lerp(r, 0.44 + n2 * 0.12, dry * 0.5); g = lerp(g, 0.41 + n2 * 0.1, dry * 0.42); b = lerp(b, 0.17, dry * 0.4);
    const sp = n2 > 0.3 ? 0.72 : 1; o.r = r * sp; o.g = g * sp; o.b = b * sp; o.h = n2 * 0.8 + n1 * 0.3;
  }, 3.5)],
  ['dirt', () => { const w = worley(40); return genTex(512, (u, v, o) => {
    const n1 = fbm(u * 5, v * 5, 5, 5, 5), n2 = fbm(u * 40, v * 40, 40, 40, 3); w(u * 40, v * 40);
    const pr = h1(WID), peb = pr > 0.72 ? smooth(0.3, 0.16, W1) : 0;
    let r = 0.40 + n1 * 0.2 + n2 * 0.08, g = 0.31 + n1 * 0.16 + n2 * 0.06, b = 0.22 + n1 * 0.11 + n2 * 0.05;
    const pc = 0.33 + pr * 0.12; r = lerp(r, pc * 1.05, peb * 0.6); g = lerp(g, pc * 0.95, peb * 0.6); b = lerp(b, pc * 0.82, peb * 0.6);
    o.r = r; o.g = g; o.b = b; o.h = n2 * 0.5 + n1 * 0.4 + peb * (1 - W1) * 0.5;
  }, 4); }],
  ['vereda', () => genTex(512, (u, v, o) => {
    const tu = u * 4, tv = v * 4, iu = Math.floor(tu), iv = Math.floor(tv), fu = tu - iu, fv = tv - iv;
    const tone = h1(iu * 7 + iv * 13 + 3) - 0.5, grout = Math.min(fu, 1 - fu, fv, 1 - fv) < 0.022;
    const su = (fu * 4) % 1, sv = (fv * 4) % 1, bump = su > 0.2 && su < 0.8 && sv > 0.2 && sv < 0.8 ? 1 : 0;
    const n = fbm(u * 32, v * 32, 32, 32, 3), stain = fbm(u * 3, v * 3, 3, 3, 4), chip = h1(iu * 31 + iv * 17) > 0.93 && fu > 0.6 && fv < 0.35 ? 0.1 : 0;
    let c = 0.74 + tone * 0.06 + n * 0.05 - Math.max(0, stain) * 0.13 - chip;
    if (grout) c = 0.45 + n * 0.04;
    o.r = c * 1.03; o.g = c * 0.99; o.b = c * 0.92; o.h = grout ? 0 : 0.45 + bump * 0.3 + n * 0.12 - chip * 2;
  }, 3)],
  ['sand', () => genTex(512, (u, v, o) => {
    const w = fbm(u * 4, v * 4, 4, 4, 3), rip = Math.sin((v * 10 + u + w * 1.8) * Math.PI * 2), gr = fbm(u * 80, v * 80, 80, 80, 2), n1 = fbm(u * 6, v * 6, 6, 6, 4);
    o.r = 0.80 + n1 * 0.12 + gr * 0.1; o.g = 0.72 + n1 * 0.11 + gr * 0.09; o.b = 0.55 + n1 * 0.09 + gr * 0.07; o.h = rip * 0.25 + gr * 0.6 + n1 * 0.3;
  }, 3)],
  ['rock', () => { const w = worley(5); return genTex(512, (u, v, o) => {
    const r1 = ridged(u * 4, v * 4, 4, 6), n = fbm(u * 16, v * 16, 16, 16, 4);
    const wx = fbm(u * 3, v * 3, 3, 3, 3) * 0.9, wy = fbm(u * 3 + 1.5, v * 3, 3, 3, 3) * 0.9; w(u * 5 + wx, v * 5 + wy);
    const crack = (1 - smooth(0, 0.035, W2 - W1)) * smooth(-0.1, 0.25, fbm(u * 6, v * 6, 6, 6, 3)), lich = smooth(0.12, 0.32, fbm(u * 5, v * 5, 5, 5, 4));
    let base = 0.33 + r1 * 0.24 + n * 0.12; let r = base, g = base * 0.98, b = base * 0.94;
    r = lerp(r, 0.40, lich * 0.4); g = lerp(g, 0.44, lich * 0.5); b = lerp(b, 0.28, lich * 0.5);
    const c = 1 - crack * 0.55; o.r = r * c; o.g = g * c; o.b = b * c; o.h = r1 * 0.9 + n * 0.35 - crack * 0.7;
  }, 6); }],
  ['bark', () => genTex(256, (u, v, o) => {
    const f = fbm(u * 16, v * 2, 16, 2, 4), g2 = fbm(u * 64, v * 8, 64, 8, 2), gr = Math.pow(Math.abs(f) * 1.6, 0.7);
    const base = 0.17 + (1 - gr) * 0.2 + g2 * 0.06; o.r = base * 1.12; o.g = base * 0.86; o.b = base * 0.64; o.h = (1 - gr) + g2 * 0.4;
  }, 5)],
  ['plaster', () => genTex(256, (u, v, o) => {
    const n = fbm(u * 4, v * 4, 4, 4, 5), f = fbm(u * 64, v * 64, 64, 64, 2), st = smooth(0.08, 0.35, fbm(u * 2, v * 2, 2, 2, 4));
    const c = 0.9 + n * 0.07 + f * 0.05 - st * 0.09; o.r = c; o.g = c * 0.99; o.b = c * 0.97; o.h = f + n * 0.3;
  }, 1.6)],
  ['concrete', () => { const w = worley(32); return genTex(256, (u, v, o) => {
    const n = fbm(u * 6, v * 6, 6, 6, 5), f = fbm(u * 64, v * 64, 64, 64, 2); w(u * 32, v * 32); const pore = W1 < 0.08 && h1(WID) > 0.6 ? 0.75 : 1;
    const c = (0.58 + n * 0.1 + f * 0.05) * pore; o.r = c; o.g = c; o.b = c * 0.98; o.h = f * 0.6 + n * 0.3 + (pore < 1 ? -0.4 : 0);
  }, 2); }],
  ['planks', () => genTex(512, (u, v, o) => {
    const pi = Math.floor(u * 4), lu = u * 4 - pi, gr = fbm(u * 32, v * 2, 32, 2, 3), rings = Math.sin((fbm(u * 8, v * 2, 8, 2, 3) * 5 + lu * 2.5 + pi) * Math.PI);
    const gap = smooth(0, 0.03, lu) * smooth(0, 0.03, 1 - lu), tone = 0.82 + h1(pi + 3) * 0.3;
    const nail = (Math.hypot((lu - 0.5) * 0.25, (v % 0.5) - 0.06) < 0.012) ? 0.4 : 1;
    const k = lerp(0.22, 1, gap) * nail;
    o.r = (0.50 * tone + gr * 0.08 + rings * 0.03) * k; o.g = (0.34 * tone + gr * 0.06 + rings * 0.02) * k; o.b = (0.20 * tone + gr * 0.04) * k; o.h = gap * 0.8 + gr * 0.3 + rings * 0.05;
  }, 4)],
  ['bricks', () => genTex(512, (u, v, o) => {
    const row = Math.floor(v * 4), lv = v * 4 - row, uu = (u + (row % 2) * 0.25) % 1, col = Math.floor(uu * 2), lu = uu * 2 - col, id = row * 2 + col;
    const m = smooth(0, 0.035, lu) * smooth(0, 0.035, 1 - lu) * smooth(0, 0.06, lv) * smooth(0, 0.06, 1 - lv);
    const n = fbm(u * 8, v * 8, 8, 8, 4), f = fbm(u * 40, v * 40, 40, 40, 2), tone = 0.46 + h1(id + 7) * 0.16;
    const c = tone + n * 0.1 + f * 0.06; o.r = lerp(0.6, c * 1.02, m); o.g = lerp(0.58, c, m); o.b = lerp(0.55, c * 0.96, m); o.h = m * 0.9 + n * 0.25 + f * 0.15;
  }, 5)],
  ['tiles', () => genTex(512, (u, v, o) => {
    const row = Math.floor(v * 8), lv = v * 8 - row, uu = (u + (row % 2) * 0.0625) % 1, col = Math.floor(uu * 8), lu = uu * 8 - col, id = row * 8 + col;
    const curve = Math.sin(lu * Math.PI), lap = smooth(0.78, 1, lv), n = fbm(u * 8, v * 8, 8, 8, 4), f = fbm(u * 64, v * 64, 64, 64, 2);
    const tone = 0.85 + h1(id + 11) * 0.3, grime = smooth(0.0, 0.35, fbm(u * 3, v * 3, 3, 3, 3)) * 0.25;
    const k = (0.55 + curve * 0.45) * (1 - lap * 0.45) * (1 - grime);
    o.r = (0.64 + n * 0.08) * tone * k; o.g = (0.30 + n * 0.05) * tone * k; o.b = (0.19 + n * 0.03) * tone * k; o.h = curve * 0.9 - lap * 0.6 + f * 0.15;
  }, 5)],
  ['hbrick', () => genTex(512, (u, v, o) => {
    const row = Math.floor(v * 16), lv = v * 16 - row, uu = (u + (row % 2) * 0.125) % 1, col = Math.floor(uu * 4), lu = uu * 4 - col, id = row * 4 + col;
    const m = smooth(0, 0.03, lu) * smooth(0, 0.03, 1 - lu) * smooth(0, 0.12, lv) * smooth(0, 0.12, 1 - lv);
    const n = fbm(u * 16, v * 16, 16, 16, 3), f = fbm(u * 64, v * 64, 64, 64, 2), tone = 0.8 + h1(id + 5) * 0.35, burnt = h1(id + 9) > 0.86 ? 0.65 : 1;
    o.r = lerp(0.70, (0.58 + n * 0.08 + f * 0.05) * tone * burnt, m); o.g = lerp(0.67, (0.27 + n * 0.04) * tone * burnt, m); o.b = lerp(0.61, (0.18 + n * 0.03) * tone * burnt, m);
    o.h = m * 0.8 + f * 0.25 + n * 0.1;
  }, 5)],
  ['metal', () => genTex(512, (u, v, o) => {
    const br = fbm(u * 2, v * 128, 2, 128, 2), seam = smooth(0, 0.015, u) * smooth(0, 0.015, 1 - u) * smooth(0, 0.015, v) * smooth(0, 0.015, 1 - v);
    let rv = 0; for (const [a, b] of [[0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95], [0.5, 0.05], [0.5, 0.95], [0.05, 0.5], [0.95, 0.5]]) rv = Math.max(rv, smooth(0.016, 0.006, Math.hypot(u - a, v - b)));
    const dia = Math.abs(Math.sin((u + v) * 40 * Math.PI)) * Math.abs(Math.sin((u - v) * 40 * Math.PI)) > 0.85 ? 1 : 0;
    const c = (0.56 + br * 0.06 + dia * 0.04) * lerp(0.35, 1, seam) + rv * 0.15; o.r = c * 0.96; o.g = c; o.b = c * 1.04; o.h = seam * 0.6 + rv * 0.5 + dia * 0.25 + br * 0.1;
  }, 3)],
  ['fabric', () => genTex(256, (u, v, o) => {
    const a = Math.sin(u * Math.PI * 2 * 48), b = Math.sin(v * Math.PI * 2 * 48), wv = (Math.floor(u * 96) + Math.floor(v * 96)) % 2 ? a : b;
    const n = fbm(u * 16, v * 16, 16, 16, 2); o.r = o.g = o.b = 0.9 + n * 0.1; o.h = wv * 0.3 + n * 0.3;
  }, 2.5)],
  ['water', () => {
    const WV = [[3, 1, 0.5, 0.3], [2, -3, 0.35, 1.7], [5, 2, 0.22, 2.9], [-4, 6, 0.14, 0.8], [7, -5, 0.09, 4.1], [-9, -4, 0.06, 2.2]];
    return genTex(512, (u, v, o) => { let h = 0; for (const [a, b, amp, ph] of WV) h += Math.sin((u * a + v * b) * Math.PI * 2 + ph) * amp; h += fbm(u * 16, v * 16, 16, 16, 3) * 0.3; o.r = o.g = o.b = 1; o.h = h; }, 7);
  }],
  ['waterLo', () => genTex(512, (u, v, o) => { o.r = o.g = o.b = 1; o.h = fbm(u * 6, v * 6, 6, 6, 5) + fbm(u * 13 + 3.7, v * 13 + 1.3, 13, 13, 3) * 0.35; }, 5)],
  ['leaves', () => {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d');
    for (let i = 0; i < 230; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 215, px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r;
      const len = 34 + rng() * 26, ang = rng() * Math.PI * 2, back = i < 110;
      const hue = 82 + rng() * 26, sat = 38 + rng() * 22, lit = (back ? 14 : 22) + rng() * (back ? 10 : 18);
      x.save(); x.translate(px, py); x.rotate(ang);
      const gr = x.createLinearGradient(-len / 2, 0, len / 2, 0); gr.addColorStop(0, `hsl(${hue},${sat}%,${lit * 0.8}%)`); gr.addColorStop(1, `hsl(${hue},${sat}%,${lit * 1.15}%)`);
      x.fillStyle = gr; x.beginPath(); x.ellipse(0, 0, len / 2, len * 0.22, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = `hsla(${hue},${sat}%,${lit * 0.6}%,.8)`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(-len / 2, 0); x.lineTo(len / 2, 0); x.stroke();
      x.restore();
    }
    const stem = (sx, sy, ex, ey, w, depth) => {
      x.strokeStyle = '#3a2a18'; x.lineWidth = w; x.beginPath(); x.moveTo(sx, sy); x.lineTo(ex, ey); x.stroke();
      const n = Math.floor(Math.hypot(ex - sx, ey - sy) / 5), ang = Math.atan2(ey - sy, ex - sx);
      for (let i = 2; i < n; i++) {
        const t = i / n, cx = lerp(sx, ex, t), cy = lerp(sy, ey, t), L = (1 - t * 0.6) * (34 + rng() * 14) * (depth ? 0.7 : 1);
        for (const sgn of [-1, 1]) {
          const a = ang + sgn * (0.55 + rng() * 0.35);
          x.strokeStyle = `hsl(${118 + rng() * 22},${30 + rng() * 15}%,${12 + rng() * 14}%)`; x.lineWidth = 2 + rng();
          x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); x.stroke();
        }
      }
    };
    stem(530, 256, 1000, 250, 5, 0);
    for (let i = 0; i < 4; i++) { const t = 0.25 + i * 0.17, sx = lerp(530, 1000, t); stem(sx, 256, sx + 120, 256 + (i % 2 ? -90 : 90), 3, 1); }
    const t = texOf(cv, true); return { map: t };
  }],
  ['sprites', () => {
    const mk = (draw) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
    T.soft = mk((x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
    T.smoke = mk((x) => { for (let i = 0; i < 26; i++) { const a = rng() * 6.28, r = rng() * 30, cx = 64 + Math.cos(a) * r, cy = 64 + Math.sin(a) * r, R = 18 + rng() * 22; const g = x.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } });
    T.flash = mk((x) => { x.translate(64, 64); for (let i = 0; i < 7; i++) { x.rotate(Math.PI * 2 / 7 + rng() * 0.3); const g = x.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -6); x.lineTo(58 * (0.6 + rng() * 0.4), 0); x.lineTo(0, 6); x.fill(); } const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(1, 'rgba(255,200,80,0)'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); });
    return {};
  }],
];

/* ---------- materiales ---------- */
export const M = {};
const shaderTime = { value: 0 };
function noFlip(sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }
function makeMaterials() {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const rep = (t, s) => t; // las UV de los lotes ya están en metros
  M.plaster = S({ map: T.plaster.map, normalMap: T.plaster.nmap, vertexColors: true, roughness: 0.92 });
  M.concrete = S({ map: T.concrete.map, normalMap: T.concrete.nmap, vertexColors: true, roughness: 0.9 });
  { const A = asphaltTex(); M.asphalt = S({ map: A.map, normalMap: A.nmap, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, roughness: 0.97, envMapIntensity: 0.22 }); }
  M.glass = S({ color: 0x1c2d38, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.6 });
  M.glassT = S({ color: 0xa9c4cf, roughness: 0.03, metalness: 0, envMapIntensity: 1.5, transparent: true, opacity: 0.24, depthWrite: false });
  M.paintFlat = S({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  M.art = S({ map: artAtlas(), vertexColors: true, roughness: 0.78, metalness: 0 });
  { const ph = new THREE.DataTexture(new Uint8Array([60, 90, 40, 255]), 1, 1); ph.needsUpdate = true;
    M.timp = S({ map: ph, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.35 });
    M.timp.onBeforeCompile = (sh) => {
      sh.uniforms.uLod = impU.uLod; sh.uniforms.uCell = impU.uCell;
      sh.vertexShader = 'uniform float uLod, uCell;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `vec2 corner = normal.xy; vec3 toC = cameraPosition - position; toC.y = 0.0; float dl = length(toC); toC = dl > 0.001 ? toC / dl : vec3(0.0, 0.0, 1.0);
  vec2 cellC = (floor(position.xz / uCell) + 0.5) * uCell; bool nearCell = distance(cameraPosition.xz, cellC) < uLod;
  vec3 objectNormal = normalize(toC * 0.5 + vec3(0.0, 0.86, 0.0));`)
        .replace('#include <begin_vertex>', `vec3 transformed = position + vec3(toC.z, 0.0, -toC.x) * corner.x + vec3(0.0, corner.y, 0.0); if (nearCell) transformed = vec3(0.0, -1.0e4, 0.0);`);
    };
    M.timp.customProgramCacheKey = () => 'tree-impostor'; }
  M.wood = S({ map: rep(T.planks.map), normalMap: T.planks.nmap, vertexColors: true, roughness: 0.75 });
  M.plastic = S({ vertexColors: true, roughness: 0.45, metalness: 0 });
  M.carPaint = S({ vertexColors: true, roughness: 0.25, metalness: 0.55, envMapIntensity: 1.3 });
  M.rubber = S({ color: 0x18191b, roughness: 0.92 });
  M.chrome = S({ color: 0xd8dde2, roughness: 0.18, metalness: 1 });
  M.bark = S({ map: T.bark.map, normalMap: T.bark.nmap, vertexColors: true, roughness: 0.95 });
  M.rock = S({ map: T.rock.map, normalMap: T.rock.nmap, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true, roughness: 0.88 });
  M.leaves = S({ map: T.leaves.map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.92, envMapIntensity: 0.45 });
  M.leaves.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shaderTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat sw = sin(uTime * 1.6 + position.x * 0.27 + position.z * 0.31);\ntransformed.x += sw * 0.07; transformed.z += cos(uTime * 1.3 + position.x * 0.21) * 0.05; transformed.y += sw * 0.02;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normalize(vNormal) + vec3(0.0, 0.0, 0.55));');
  };
  M.char = S({ vertexColors: true, roughness: 0.8, normalMap: T.fabric.nmap, normalScale: new THREE.Vector2(0.6, 0.6) });
  M.visor = S({ color: 0x11161c, roughness: 0.08, metalness: 0.6, envMapIntensity: 1.6 });
  M.holo = S({ color: 0x3ff0e0, emissive: 0x18c0b2, emissiveIntensity: 1.1, transparent: true, opacity: 0.5, roughness: 0.3, depthWrite: false });
  M.cloak = S({ color: 0xbfe8ff, emissive: 0x2a6080, emissiveIntensity: 0.4, transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false });
  M.weapon = S({ vertexColors: true, roughness: 0.42, metalness: 0.55, envMapIntensity: 1.1 });
  const glowCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', 'vec3 wcol = vColor.rgb; float wgl = step(1.95, min(wcol.r, min(wcol.g, wcol.b))); vec3 wglow = wgl * (wcol - 2.0); diffuseColor.rgb *= mix(wcol, vec3(0.05), wgl);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += wglow;');
  };
  M.weapon.onBeforeCompile = (sh) => {
    glowCompile(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMk = uv.x;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMk;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
if (vMk > 9.5) {
  float mk = floor(vMk + 0.5);
  if (mk < 10.5) { roughnessFactor = 0.88; metalnessFactor = 0.0; }
  else if (mk < 11.5) { roughnessFactor = 0.3; metalnessFactor = 0.0; }
  else if (mk < 12.5) { roughnessFactor = 0.1; metalnessFactor = 1.0; }
  else if (mk < 13.5) { roughnessFactor = 0.34; metalnessFactor = 0.85; }
  else if (mk < 14.5) { roughnessFactor = 0.03; metalnessFactor = 0.15; }
  else { roughnessFactor = 0.42; metalnessFactor = 0.3; }
}`);
  };
  M.weapon.customProgramCacheKey = () => 'weapon-mk';
  M.chests = [
    S({ map: T.planks.map, normalMap: T.planks.nmap, vertexColors: true, roughness: 0.65, metalness: 0.1, emissive: 0xffb330, emissiveIntensity: 0.1 }),
    S({ map: T.planks.map, normalMap: T.planks.nmap, vertexColors: true, roughness: 0.55, metalness: 0.25, emissive: 0x3f97f0, emissiveIntensity: 0.16 }),
    S({ map: T.planks.map, normalMap: T.planks.nmap, color: 0x8a6a62, vertexColors: true, roughness: 0.5, metalness: 0.3, emissive: 0xbb66f5, emissiveIntensity: 0.2 }),
    S({ map: T.metal.map, normalMap: T.metal.nmap, color: 0xffd36a, vertexColors: true, roughness: 0.28, metalness: 0.9, emissive: 0xf9ab2a, emissiveIntensity: 0.22 }),
    S({ map: T.metal.map, normalMap: T.metal.nmap, color: 0xb8f0ff, vertexColors: true, roughness: 0.16, metalness: 0.95, emissive: 0x6fd8ff, emissiveIntensity: 0.35 }),
    S({ map: T.metal.map, normalMap: T.metal.nmap, vertexColors: true, roughness: 0.3, metalness: 0.85, emissive: 0xff1a3c, emissiveIntensity: 0.12 }),
    S({ map: T.metal.map, normalMap: T.metal.nmap, vertexColors: true, roughness: 0.2, metalness: 0.9, emissive: 0xb060ff, emissiveIntensity: 0.12 }),
  ];
  for (const m of [M.chests[5], M.chests[6]]) m.onBeforeCompile = glowCompile;
  M.chest = M.chests[0];
  M.tiles = S({ map: T.tiles.map, normalMap: T.tiles.nmap, vertexColors: true, roughness: 0.78 });
  M.vereda = S({ map: T.vereda.map, normalMap: T.vereda.nmap, vertexColors: true, roughness: 0.86 });
  M.glowV = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  M.winGlow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, visible: false });
  { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv); M.lpool = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, visible: false, polygonOffset: true, polygonOffsetFactor: -4 }); }
  M.pool = new THREE.MeshStandardMaterial({ color: 0x46b4dc, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.74, envMapIntensity: 1.3, depthWrite: false });
  M.hbrick = S({ map: T.hbrick.map, normalMap: T.hbrick.nmap, vertexColors: true, roughness: 0.9 });
  M.wire = S({ color: 0x1a1a1a, roughness: 0.6 });
  M.supply = S({ map: T.metal.map, normalMap: T.metal.nmap, vertexColors: true, roughness: 0.45, metalness: 0.5, emissive: 0x3a9cff, emissiveIntensity: 0.1 });
  M.fabricBalloon = S({ color: 0xf0f0f0, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  M.build = [0, 1, 2].map((i) => [1, 0.8, 0.6, 0.4, 0.2, 0].map((k) => {
    const g = 0.45 + 0.55 * k, t = [T.planks, T.bricks, T.metal][i];
    return S({ map: t.map, normalMap: t.nmap, color: new THREE.Color(g, g, g), roughness: [0.78, 0.85, 0.42][i], metalness: [0, 0, 0.6][i] });
  }));
}
export const buildMat = (mi, k = 1) => M.build[mi][clamp(Math.round((1 - k) * 5), 0, 5)];

/* ---------- cielo, entorno y agua ---------- */
let sky = null, skyEnv = null;
/* hora del día: el sol, el cielo, la niebla y el reflejo del entorno cambian juntos */
export const TOD = {
  manana: { n: 'Mañana', el: 13, az: 108, sun: 0xffdcb4, si: 5.4, fog: [1.5, 1.68, 1.98], hs: 0xd6e6ff, hg: 0x5a6644, hi: 0.58, tur: 2.4, ray: 1.7, mie: 0.006, env: 1.05, exp: 0.54 },
  mediodia: { n: 'Mediodía', el: 27, az: 228, sun: 0xffe4c0, si: 6.6, fog: [1.62, 1.82, 2.12], hs: 0xcfe3ff, hg: 0x56653f, hi: 0.6, tur: 3.0, ray: 1.25, mie: 0.005, env: 1.15, exp: 0.5 },
  noche: { n: 'Noche', el: 34, az: 140, sun: 0x9db4ff, si: 1.6, fog: [0.06, 0.08, 0.14], hs: 0x56689a, hg: 0x1c1f26, hi: 0.95, tur: 0.6, ray: 0.35, mie: 0.002, env: 0.38, exp: 1.4, night: true },
  atardecer: { n: 'Atardecer', el: 5, az: 252, sun: 0xff9a58, si: 4.6, fog: [1.78, 1.36, 1.14], hs: 0xffc9a2, hg: 0x4a4636, hi: 0.5, tur: 7, ray: 2.6, mie: 0.014, env: 0.85, exp: 0.62 },
};
export let todName = 'mediodia';
function rebuildEnv() {
  if (!sky) return;
  const u = sky.material.uniforms;
  const pm = new THREE.PMREMGenerator(renderer), env = new THREE.Scene(), s2 = new Sky(); s2.scale.setScalar(1000);
  const u2 = s2.material.uniforms; for (const k of Object.keys(u)) if (u2[k] && u[k].value !== undefined) { if (u[k].value.copy) u2[k].value.copy(u[k].value); else u2[k].value = u[k].value; }
  u2.cloudCoverage.value = 0.3; u2.showSunDisc.value = 0;
  env.add(s2);
  const tex = pm.fromScene(env, 0, 0.1, 2000).texture;
  if (skyEnv) skyEnv.dispose();
  skyEnv = tex; scene.environment = tex;
  pm.dispose(); s2.geometry.dispose(); s2.material.dispose();
}
export function setTimeOfDay(k) {
  const P = TOD[k] || TOD.mediodia; todName = TOD[k] ? k : 'mediodia';
  SUN_DIR.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - P.el), THREE.MathUtils.degToRad(P.az));
  sun.color.setHex(P.sun); sun.intensity = P.si;
  hemi.color.setHex(P.hs); hemi.groundColor.setHex(P.hg); hemi.intensity = P.hi;
  FOG_BASE.setRGB(...P.fog);
  renderer.toneMappingExposure = P.exp;
  scene.environmentIntensity = P.env;
  if (sky) { const u = sky.material.uniforms; u.turbidity.value = P.tur; u.rayleigh.value = P.ray; u.mieCoefficient.value = P.mie; u.sunPosition.value.copy(SUN_DIR); if (P.night) u.sunPosition.value.set(SUN_DIR.x, -0.22, SUN_DIR.z).normalize(); rebuildEnv(); }
  const nk = P.night ? 1 : todName === 'atardecer' ? 0.35 : 0;
  if (M.winGlow) { M.winGlow.opacity = 0.95 * nk; M.winGlow.visible = nk > 0; M.lpool.opacity = 0.6 * nk; M.lpool.visible = nk > 0; }
  for (const [m, c] of horizonMats) m.color.copy(c).multiplyScalar(P.night ? 0.07 : 1);
  if (stars) { stars.visible = !!P.night; moon.visible = !!P.night; moon.position.copy(SUN_DIR).multiplyScalar(1300); moon.lookAt(0, 0, 0); }
}
let stars = null, moon = null;
function makeSky() {
  { const n = 1800, P = new Float32Array(n * 3), C = new Float32Array(n * 3); let sd = 77; const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    for (let i = 0; i < n; i++) { const u = R(), v = R() * 0.92 + 0.08, th = u * Math.PI * 2, r = Math.sqrt(1 - v * v); P[i * 3] = Math.cos(th) * r * 1400; P[i * 3 + 1] = v * 1400; P[i * 3 + 2] = Math.sin(th) * r * 1400; const b = 0.5 + R() * 0.8, w = R(); C[i * 3] = b * (w < 0.15 ? 0.8 : 1); C[i * 3 + 1] = b * 0.95; C[i * 3 + 2] = b * (w > 0.85 ? 0.8 : 1.05); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false, toneMapped: false })); stars.visible = false; stars.frustumCulled = false; scene.add(stars);
    moon = new THREE.Mesh(new THREE.CircleGeometry(38, 32), new THREE.MeshBasicMaterial({ color: 0xf2eedc, fog: false, toneMapped: false })); moon.visible = false; scene.add(moon); }
  sky = new Sky(); sky.scale.setScalar(3000);
  const u = sky.material.uniforms;
  u.turbidity.value = 3.0; u.rayleigh.value = 1.25; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.86; u.sunPosition.value.copy(SUN_DIR);
  u.cloudCoverage.value = 0.32; u.cloudDensity.value = 0.5; u.cloudScale.value = 0.00022; u.cloudSpeed.value = 0.00003; u.cloudElevation.value = 0.55;
  scene.add(sky);
  rebuildEnv();
  scene.environmentIntensity = 1.15;
}
let waterMesh = null, waterU = null;
function makeWater() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.07, metalness: 0, transparent: true, envMapIntensity: 1.0 });
  const U = { uTime: shaderTime, tWN: { value: T.water.nmap }, tWL: { value: T.waterLo.nmap }, tH: { value: null }, uWorld: { value: WORLD } }; waterU = U;
  m.onBeforeCompile = (sh) => {
    U.tH.value = grass.U ? grass.U.tHeight.value : null;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime, uWorld; uniform sampler2D tWN, tWL, tH; varying vec3 vWP;
float hBilin(vec2 uv) { vec2 ts = vec2(textureSize(tH, 0)), p = uv * ts - 0.5, f = fract(p), b = (floor(p) + 0.5) / ts, o = 1.0 / ts; return mix(mix(texture2D(tH, b).r, texture2D(tH, b + vec2(o.x, 0.0)).r, f.x), mix(texture2D(tH, b + vec2(0.0, o.y)).r, texture2D(tH, b + o).r, f.x), f.y); }
vec3 perturbW(vec3 eye, vec3 N, vec3 mapN, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 Tg = q1p * st0.x + q0p * st1.x, Bg = q1p * st0.y + q0p * st1.y;
  float det = max(dot(Tg, Tg), dot(Bg, Bg)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return normalize(Tg * (mapN.x * sc) + Bg * (mapN.y * sc) + N * mapN.z);
}`).replace('#include <map_fragment>', `
vec2 huv = clamp((vWP.xz + uWorld * 0.5) / uWorld, 0.001, 0.999);
float wDepth = 0.25 - hBilin(huv);
float dk = smoothstep(0.0, 7.0, wDepth);
diffuseColor.rgb = mix(vec3(0.09, 0.36, 0.36), vec3(0.004, 0.045, 0.075), dk);
float mac = texture2D(tWL, vWP.xz * 0.0007 + vec2(0.31, 0.72)).r;
diffuseColor.rgb *= 0.86 + 0.26 * mac;
diffuseColor.a = mix(0.3, 0.96, smoothstep(0.0, 2.4, wDepth));
float shoreF = 1.0 - smoothstep(0.02, 0.4, wDepth);
float fn = texture2D(tWN, vWP.xz * 0.09 + vec2(uTime * 0.03, uTime * 0.01)).g;
float fn2 = texture2D(tWN, vWP.xz * 0.23 - vec2(uTime * 0.02, uTime * 0.034)).r;
float wave = sin(wDepth * 5.2 - uTime * 1.3 + fn * 3.2);
float bands = smoothstep(0.72, 0.96, wave) * (1.0 - smoothstep(0.12, 1.25, wDepth)) * smoothstep(0.3, 0.62, fn2 + 0.15);
float edgeF = (1.0 - smoothstep(0.0, 0.1 + fn2 * 0.14, wDepth)) * (0.6 + 0.4 * sin(uTime * 1.3 + fn * 6.0));
float foamW = clamp(max(max(bands, edgeF), shoreF * smoothstep(0.5, 0.78, fn) * 0.7), 0.0, 1.0);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.88, 0.88), foamW * 0.85);
diffuseColor.a = max(diffuseColor.a, foamW * 0.75);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.6, foamW);')
      .replace('#include <normal_fragment_maps>', `
float wd = length(vViewPosition), f2 = 1.0 - smoothstep(25.0, 120.0, wd), f1 = 1.0 - 0.85 * smoothstep(55.0, 380.0, wd);
mat2 r1 = mat2(0.825, 0.565, -0.565, 0.825), r2 = mat2(0.454, -0.891, 0.891, 0.454);
vec2 w1 = (r1 * vWP.xz) * 0.045 + vec2(uTime * 0.018, uTime * 0.011);
vec2 w2 = (r2 * vWP.xz) * 0.12 + vec2(-uTime * 0.026, uTime * 0.017);
vec2 w3 = (r1 * vWP.xz) * 0.009 + vec2(uTime * 0.005, -uTime * 0.004), w3b = (r2 * vWP.xz) * 0.0123 + vec2(-uTime * 0.004, uTime * 0.003) + 0.37;
vec2 w4 = (r2 * vWP.xz) * 0.0021 + vec2(uTime * 0.0021, uTime * 0.0013);
vec3 n1 = mix(texture2D(tWL, w1 * 0.7).xyz, texture2D(tWN, w1).xyz, f2) * 2.0 - 1.0, n2 = texture2D(tWN, w2).xyz * 2.0 - 1.0, n3 = (texture2D(tWL, w3).xyz + texture2D(tWL, w3b).xyz) - 1.0, n4 = texture2D(tWL, w4).xyz * 2.0 - 1.0;
vec3 wn = normalize(vec3(n1.xy * 0.4 * f1 + n2.xy * 0.2 * f2 + n3.xy * (0.42 - 0.12 * (1.0 - f1)) + n4.xy * 0.1 * (1.0 - f2), 1.0));
normal = perturbW(-vViewPosition, normal, wn, vWP.xz * 0.045);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directSpecular *= 0.28 * (1.0 - foamW);`);
  };
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), m);
  waterMesh.rotation.x = -Math.PI / 2; waterMesh.position.y = 0.25; waterMesh.receiveShadow = true; waterMesh.renderOrder = 1;
  scene.add(waterMesh);
}

/* ---------- terreno ---------- */
/* terreno en mosaicos: detalle alto cerca, bajo lejos; el fondo del mar profundo no se dibuja */
const TILES = 8;
function terrainTile(cx, cz, S, N) {
  const step = S / N, M = N + 3, H = new Float32Array(M * M);
  let maxH = -99;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const h = terrainH(cx - S / 2 + (i - 1) * step, cz - S / 2 + (j - 1) * step); H[j * M + i] = h; if (h > maxH) maxH = h; }
  if (maxH < -4.6) return null;
  const n = (N + 1) * (N + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), sp = new Float32Array(n * 4), tn = new Float32Array(n);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const k = j * (N + 1) + i, x = cx - S / 2 + i * step, z = cz - S / 2 + j * step, h = H[(j + 1) * M + i + 1];
    let nx = H[(j + 1) * M + i] - H[(j + 1) * M + i + 2], ny = 2 * step, nz = H[j * M + i + 1] - H[(j + 2) * M + i + 1];
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    pos[k * 3] = x - cx; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z - cz;
    nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
    sp.set(h < -3 ? [0, 0, 1, 0] : splatAt(x, z, h, ny), k * 4);
    tn[k] = 0.84 + 0.3 * fbm2(x * 0.018 + 3, z * 0.018) + (fbm2(x * 0.11, z * 0.11) - 0.47) * 0.12;
  }
  const idx = new Uint32Array(N * N * 6); let q = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('splat', new THREE.BufferAttribute(sp, 4)); geo.setAttribute('tint', new THREE.BufferAttribute(tn, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere();
  return geo;
}
const terrainTiles = [];
let terrainMat = null;
const terrainHolesU = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] };
export function setTerrainHoles(rects) { terrainHolesU.value.forEach((v, i) => { const r = rects[i]; if (r) v.set(r.minX, r.minZ, r.maxX, r.maxZ); else v.set(0, 0, 0, 0); }); }
function makeTerrain() {
  if (terrainMat) return buildTerrainTiles(terrainMat);
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.6 });
  const U = { uHoles: terrainHolesU, uTime: shaderTime, tG: { value: T.grass.map }, tGn: { value: T.grass.nmap }, tD: { value: T.dirt.map }, tDn: { value: T.dirt.nmap }, tS: { value: T.sand.map }, tSn: { value: T.sand.nmap }, tR: { value: T.rock.map }, tRn: { value: T.rock.nmap } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat;\nattribute float tint;\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying float vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvTint = tint;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tG, tGn, tD, tDn, tS, tSn, tR, tRn; uniform float uTime; uniform vec4 uHoles[4];
varying vec4 vSplat; varying vec3 vWP; varying float vTint;
vec3 tNormal; float tWet;
vec3 perturbT(vec3 eye, vec3 N, vec3 mapN, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 Tg = q1p * st0.x + q0p * st1.x, Bg = q1p * st0.y + q0p * st1.y;
  float det = max(dot(Tg, Tg), dot(Bg, Bg)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return normalize(Tg * (mapN.x * sc) + Bg * (mapN.y * sc) + N * mapN.z);
}`).replace('#include <map_fragment>', `
for (int i = 0; i < 4; i++) { vec4 hq = uHoles[i]; if (vWP.x > hq.x && vWP.x < hq.z && vWP.z > hq.y && vWP.z < hq.w) discard; }
vec2 uA = vWP.xz * 0.22, uB = vWP.xz * 0.047;
vec3 cg = mix(texture2D(tG, uA).rgb, texture2D(tG, uB).rgb, 0.45);
vec3 cd = mix(texture2D(tD, uA).rgb, texture2D(tD, uB * 1.7).rgb, 0.35);
vec3 cs = mix(texture2D(tS, uA).rgb, texture2D(tS, uB).rgb, 0.4);
vec3 cr = mix(texture2D(tR, uA * 0.6).rgb, texture2D(tR, uB).rgb, 0.4);
vec4 hb = vec4(dot(cg, vec3(0.33)), dot(cd, vec3(0.33)), dot(cs, vec3(0.33)), dot(cr, vec3(0.33)));
vec4 ww = vSplat * (0.55 + hb * 1.4); ww = pow(max(ww, vec4(0.0)), vec4(2.2)); ww /= max(dot(ww, vec4(1.0)), 1e-4);
vec3 col = cg * ww.x + cd * ww.y + cs * ww.z + cr * ww.w;
tWet = (1.0 - smoothstep(0.3, 1.25, vWP.y)) * (ww.z + ww.y);
col *= mix(1.0, 0.5, tWet) * vTint;
col *= mix(vec3(1.0), vec3(0.3, 0.46, 0.48), smoothstep(0.25, -3.0, vWP.y));
float shoreB = smoothstep(0.62, 0.32, vWP.y) * smoothstep(0.18, 0.3, vWP.y);
float wv = sin(vWP.y * 18.0 - uTime * 1.3 + texture2D(tS, vWP.xz * 0.03).r * 6.0) * 0.5 + 0.5;
float foam = shoreB * smoothstep(0.6, 0.95, wv) * (0.5 + 0.6 * texture2D(tS, vWP.xz * 0.35).r);
col = mix(col, vec3(0.88, 0.9, 0.9), clamp(foam, 0.0, 0.85));
tWet = max(tWet, foam);
diffuseColor.rgb *= col;
vec2 uC = uA * 3.3;
vec3 nm = (texture2D(tGn, uA).xyz * 2.0 - 1.0) * ww.x + (texture2D(tDn, uA).xyz * 2.0 - 1.0) * ww.y + (texture2D(tSn, uA).xyz * 2.0 - 1.0) * ww.z + (texture2D(tRn, uA * 0.6).xyz * 2.0 - 1.0) * ww.w;
nm.xy += ((texture2D(tGn, uC).xy * 2.0 - 1.0) * ww.x + (texture2D(tDn, uC).xy * 2.0 - 1.0) * ww.y + (texture2D(tRn, uC * 0.6).xy * 2.0 - 1.0) * ww.w) * 0.45;
tNormal = normalize(vec3(nm.xy, max(nm.z, 0.2)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.28, tWet);')
      .replace('#include <normal_fragment_maps>', 'normal = perturbT(-vViewPosition, normal, tNormal, vWP.xz * 0.22);');
  };
  terrainMat = m; buildTerrainTiles(m);
}
function buildTerrainTiles(m) {
  for (const t of terrainTiles) { scene.remove(t); t.levels.forEach((l) => l.object.geometry.dispose()); }
  terrainTiles.length = 0;
  const S = WORLD / TILES;
  for (let tj = 0; tj < TILES; tj++) for (let ti = 0; ti < TILES; ti++) {
    const cx = -WORLD / 2 + (ti + 0.5) * S, cz = -WORLD / 2 + (tj + 0.5) * S;
    const hi = terrainTile(cx, cz, S, 96); if (!hi) continue;
    const lo = terrainTile(cx, cz, S, 32);
    const lod = new THREE.LOD(); lod.position.set(cx, 0, cz);
    for (const [g, d] of [[hi, 0], [lo, 330]]) { const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = false; lod.addLevel(mesh, d); }
    scene.add(lod); terrainTiles.push(lod);
  }
}

/* ---------- pasto 3D que sigue a la cámara ---------- */
const GN = 1024;
let grassBase = null;
export const grass = { mesh: null, dens: null, densTex: null, U: null };
function fillHeights(hData, base) {
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = ((i + 0.5) / GN) * WORLD - WORLD / 2, z = ((j + 0.5) / GN) * WORLD - WORLD / 2, h = terrainH(x, z);
    hData[j * GN + i] = THREE.DataUtils.toHalfFloat(h);
    base[j * GN + i] = h < 0.9 ? 0 : clamp(splatAt(x, z, h, terrainNormalY(x, z))[0] * 1.25 - 0.1, 0, 1);
  }
}
/* cambia de mundo: terreno, alturas del pasto y profundidad del agua */
export function setWorldTerrain() {
  buildTerrainTiles(terrainMat);
  const hTex = grass.U.tHeight.value;
  fillHeights(hTex.image.data, grassBase); hTex.needsUpdate = true;
  grass.U.uWorld.value = WORLD; if (waterU) waterU.uWorld.value = WORLD;
  setGrassHouses([]);
}
function makeGrass() {
  const hData = new Uint16Array(GN * GN), base = new Float32Array(GN * GN);
  fillHeights(hData, base);
  grassBase = base;
  const hTex = new THREE.DataTexture(hData, GN, GN, THREE.RedFormat, THREE.HalfFloatType);
  hTex.magFilter = hTex.minFilter = THREE.LinearFilter; hTex.needsUpdate = true;
  grass.dens = new Uint8Array(GN * GN);
  grass.densTex = new THREE.DataTexture(grass.dens, GN, GN, THREE.RedFormat, THREE.UnsignedByteType);
  grass.densTex.magFilter = grass.densTex.minFilter = THREE.LinearFilter;
  setGrassHouses([]);
  /* un manojo de 6 hojas curvas */
  const pos = [], idx = [];
  for (let b = 0; b < 6; b++) {
    const a = rng() * Math.PI * 2, r = rng() * 0.16, ox = Math.cos(a) * r, oz = Math.sin(a) * r, rot = rng() * Math.PI * 2, lean = 0.15 + rng() * 0.25, wid = 0.045 + rng() * 0.02;
    const cx = Math.cos(rot), sz = Math.sin(rot), start = pos.length / 3;
    for (let s = 0; s <= 4; s++) {
      const t = s / 4, w = wid * (1 - t * 0.92), fwd = lean * t * t;
      for (const sd of [-1, 1]) { const lx = sd * w * 0.5, lz = fwd; pos.push(ox + lx * cx - lz * sz, t, oz + lx * sz + lz * cx); }
    }
    for (let s = 0; s < 4; s++) { const k = start + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  const MAX = 90000, P = 100, aPos = new Float32Array(MAX * 2), aRnd = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) { aPos[i * 2] = rng() * P; aPos[i * 2 + 1] = rng() * P; aRnd[i * 4] = rng() * 6.283; aRnd[i * 4 + 1] = 0.32 + rng() * 0.42; aRnd[i * 4 + 2] = rng(); aRnd[i * 4 + 3] = rng() * 0.98 + 0.02; }
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 4));
  geo.instanceCount = 30000;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  grass.U = { tHeight: { value: hTex }, tDens: { value: grass.densTex }, uCam: { value: new THREE.Vector3() }, uTime: shaderTime, uPatch: { value: P }, uWorld: { value: WORLD } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, grass.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D tHeight, tDens; uniform vec3 uCam; uniform float uTime, uPatch, uWorld;
attribute vec2 aPos; attribute vec4 aRnd; varying float vT; varying float vVar;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
vec3 transformed = vec3(position);
vec2 base = uCam.xz - uPatch * 0.5;
vec2 wp = base + mod(aPos - base, uPatch);
vec2 tuv = (wp + uWorld * 0.5) / uWorld;
float th = texture2D(tHeight, tuv).r;
float dens = texture2D(tDens, tuv).r;
float fade = 1.0 - smoothstep(uPatch * 0.3, uPatch * 0.47, length(wp - uCam.xz));
float s = aRnd.y * step(aRnd.w, dens) * fade;
vT = position.y; vVar = aRnd.z;
float c = cos(aRnd.x), sn = sin(aRnd.x);
transformed.xz = mat2(c, -sn, sn, c) * transformed.xz * (0.55 + s * 0.9);
transformed.y *= s;
float wv = sin(uTime * 1.8 + wp.x * 0.33 + wp.y * 0.21) * 0.6 + sin(uTime * 3.1 + wp.x * 0.9 - wp.y * 0.5) * 0.25;
float bend = vT * vT * s;
transformed.x += wv * bend * 0.35; transformed.z += wv * bend * 0.2;
transformed.xz += wp; transformed.y += th - 0.03;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying float vVar;')
      .replace('#include <color_fragment>', 'vec3 tipC = vVar > 0.9 ? mix(vec3(0.34, 0.28, 0.12), vec3(0.46, 0.38, 0.19), (vVar - 0.9) * 10.0) : mix(vec3(0.095, 0.2, 0.035), vec3(0.2, 0.23, 0.06), vVar * vVar);\ndiffuseColor.rgb = mix(vec3(0.016, 0.04, 0.008), tipC, smoothstep(0.0, 1.0, vT));');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(normalize(vNormal) + vec3(0.0, 0.0, 0.9));');
  };
  grass.mesh = new THREE.Mesh(geo, m);
  grass.mesh.frustumCulled = false; grass.mesh.receiveShadow = true;
  grass.mesh.layers.set(1); camera.layers.enable(1);
  scene.add(grass.mesh);
}
/* flores silvestres: tallo y corola, en manchones que siguen a la cámara como el pasto */
const flowers = {};
function makeFlowers() {
  const pos = [], part = [], idx = [];
  const quad = (pts, pv) => { const k = pos.length / 3; for (const q of pts) { pos.push(...q); part.push(pv); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  quad([[-0.008, 0, 0], [0.008, 0, 0], [0.008, 1, 0], [-0.008, 1, 0]], 0);
  quad([[0, 0, -0.008], [0, 0, 0.008], [0, 1, 0.008], [0, 1, -0.008]], 0);
  for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3, c = Math.cos(a) * 0.06, sn = Math.sin(a) * 0.06; quad([[-c, 0.97, -sn], [c, 0.97, sn], [c, 1.03, sn], [-c, 1.03, -sn]], 1); }
  quad([[-0.06, 1.0, -0.06], [0.06, 1.0, -0.06], [0.06, 1.0, 0.06], [-0.06, 1.0, 0.06]], 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  geo.setIndex(idx);
  const MAX = 16000, P = 60, aPos = new Float32Array(MAX * 2), aRnd = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) { aPos[i * 2] = rng() * P; aPos[i * 2 + 1] = rng() * P; aRnd[i * 4] = rng() * 6.283; aRnd[i * 4 + 1] = 0.22 + rng() * 0.2; aRnd[i * 4 + 2] = rng(); aRnd[i * 4 + 3] = rng(); }
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 4));
  geo.instanceCount = Math.floor(Q.grass * 0.12);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  flowers.U = { tHeight: grass.U.tHeight, tDens: grass.U.tDens, uCam: grass.U.uCam, uTime: shaderTime, uPatch: { value: P }, uWorld: grass.U.uWorld };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, flowers.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D tHeight, tDens; uniform vec3 uCam; uniform float uTime, uPatch, uWorld;
attribute vec2 aPos; attribute vec4 aRnd; attribute float part; varying float vPart; varying float vVar;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
vec3 transformed = vec3(position);
vec2 base = uCam.xz - uPatch * 0.5;
vec2 wp = base + mod(aPos - base, uPatch);
vec2 tuv = (wp + uWorld * 0.5) / uWorld;
float th = texture2D(tHeight, tuv).r, dens = texture2D(tDens, tuv).r;
float clump = smoothstep(0.25, 0.75, sin(wp.x * 0.083 + 1.7) * sin(wp.y * 0.071 - 0.6) + sin(wp.x * 0.031 - wp.y * 0.027) * 0.6);
float fade = 1.0 - smoothstep(uPatch * 0.32, uPatch * 0.48, length(wp - uCam.xz));
float s = aRnd.y * step(0.55, dens) * step(aRnd.w, clump) * fade;
vPart = part; vVar = aRnd.z;
float c = cos(aRnd.x), sn = sin(aRnd.x);
transformed.xz = mat2(c, -sn, sn, c) * transformed.xz * (part > 0.5 ? 1.0 + aRnd.z * 0.6 : 1.0);
transformed *= s > 0.0 ? 1.0 : 0.0;
transformed.y *= s;
if (part > 0.5) transformed.y += (s > 0.0 ? 1.0 : 0.0) * 0.0;
float wv = sin(uTime * 1.9 + wp.x * 0.4 + wp.y * 0.25) * 0.05;
transformed.x += wv * position.y * s; transformed.xz += wp; transformed.y += th - 0.02;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying float vVar;')
      .replace('#include <color_fragment>', `vec3 fc = vVar < 0.3 ? vec3(0.92, 0.9, 0.84) : vVar < 0.5 ? vec3(0.95, 0.76, 0.12) : vVar < 0.68 ? vec3(0.55, 0.36, 0.85) : vVar < 0.84 ? vec3(0.9, 0.24, 0.2) : vec3(0.98, 0.55, 0.72);
diffuseColor.rgb = vPart > 0.5 ? fc * 0.8 : vec3(0.08, 0.17, 0.04);`);
  };
  flowers.mesh = new THREE.Mesh(geo, m);
  flowers.mesh.frustumCulled = false; flowers.mesh.receiveShadow = true;
  flowers.mesh.layers.set(1);
  scene.add(flowers.mesh);
}
export function setGrassHouses(boxes) {
  const d = grass.dens; if (!d) return;
  for (let i = 0; i < d.length; i++) d[i] = grassBase[i] * 255;
  const toI = (x) => Math.floor(((x + WORLD / 2) / WORLD) * GN);
  for (const b of boxes) {
    const i0 = clamp(toI(b.minX - 0.6), 0, GN - 1), i1 = clamp(toI(b.maxX + 0.6), 0, GN - 1), j0 = clamp(toI(b.minZ - 0.6), 0, GN - 1), j1 = clamp(toI(b.maxZ + 0.6), 0, GN - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) d[j * GN + i] = 0;
  }
  grass.densTex.needsUpdate = true;
}

/* ---------- vegetación, rocas, casas, autos ---------- */
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
/* ---------- cuadros: 8 pinturas originales dibujadas en un lienzo (paisajes, mar, noche, flores, formas) ---------- */
function artAtlas() {
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const x = cv.getContext('2d'); let sd = 907; const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const grad = (y0, y1, stops) => { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); return g; };
  const hills = (base, amp, col, k = 0.02, ph = 0) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, S); for (let i = 0; i <= S; i += 4) x.lineTo(i, base + Math.sin(i * k + ph) * amp + Math.sin(i * k * 2.7 + ph * 2) * amp * 0.35); x.lineTo(S, S); x.fill(); };
  const disc = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); };
  const paint = [
    () => { x.fillStyle = grad(0, S, ['#8fc3e6', '#d9ecf2', '#f6e7c4']); x.fillRect(0, 0, S, S); disc(190, 70, 26, '#fff1b8'); hills(150, 14, '#7aa35a', 0.018, 1); hills(175, 12, '#5d8a44', 0.026, 3); hills(205, 9, '#46713a', 0.033, 5); x.fillStyle = '#f2e8d8'; x.fillRect(70, 160, 26, 18); x.fillStyle = '#b4503a'; x.beginPath(); x.moveTo(66, 161); x.lineTo(83, 147); x.lineTo(100, 161); x.fill(); },
    () => { x.fillStyle = grad(0, 150, ['#3a4f8a', '#d9785a', '#f6c46a']); x.fillRect(0, 0, S, 150); disc(128, 150, 34, '#ffdf8a'); x.fillStyle = grad(150, S, ['#3d5f86', '#1f3350']); x.fillRect(0, 150, S, S - 150); x.strokeStyle = 'rgba(255,220,150,.55)'; x.lineWidth = 2; for (let i = 0; i < 26; i++) { const yy = 156 + i * 4, w = 50 - i * 1.6; x.beginPath(); x.moveTo(128 - w + R() * 8, yy); x.lineTo(128 + w - R() * 8, yy); x.stroke(); } x.fillStyle = '#f4efe6'; x.beginPath(); x.moveTo(60, 168); x.lineTo(60, 122); x.lineTo(84, 166); x.fill(); x.fillStyle = '#2a2420'; x.fillRect(48, 168, 44, 6); },
    () => { x.fillStyle = '#7a2e2a'; x.fillRect(0, 0, S, S); const c = ['#e08a3a', '#c4473a', '#f2c25a']; for (let i = 0; i < 3; i++) { x.fillStyle = c[i]; x.globalAlpha = 0.9; x.fillRect(26, 22 + i * 74, S - 52, 62); } x.globalAlpha = 1; },
    () => { x.fillStyle = grad(0, S, ['#0b1430', '#1e2f5e', '#3a4a7a']); x.fillRect(0, 0, S, S); for (let i = 0; i < 90; i++) disc(R() * S, R() * 170, R() * 1.4 + 0.4, 'rgba(255,250,220,' + (0.5 + R() * 0.5) + ')'); disc(180, 60, 22, '#f4ecc8'); disc(190, 54, 20, '#1a2850'); hills(200, 16, '#101a2e', 0.022, 2); disc(70, 196, 2.5, '#ffd27a'); },
    () => { x.fillStyle = grad(0, S, ['#e9dcc0', '#cdb894']); x.fillRect(0, 0, S, S); x.fillStyle = '#8a6a4a'; x.fillRect(0, 196, S, 60); x.fillStyle = '#3c6a8a'; x.beginPath(); x.moveTo(98, 200); x.lineTo(158, 200); x.lineTo(150, 140); x.lineTo(106, 140); x.fill(); x.strokeStyle = '#4a7a3a'; x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(128, 142); x.lineTo(70 + i * 15, 60 + (i % 3) * 18); x.stroke(); } const fc = ['#d8403a', '#f2c040', '#f4f0e8', '#c04a8a', '#e8783a']; for (let i = 0; i < 9; i++) disc(70 + i * 15, 60 + (i % 3) * 18, 11 + R() * 5, fc[i % 5]); },
    () => { x.fillStyle = grad(0, 140, ['#a9cbe0', '#e4eef2']); x.fillRect(0, 0, S, 140); const pk = (a, b, c, col, snow) => { x.fillStyle = col; x.beginPath(); x.moveTo(a, 140); x.lineTo(b, c); x.lineTo(a + (b - a) * 2, 140); x.fill(); x.fillStyle = snow; x.beginPath(); x.moveTo(b - (b - a) * 0.28, c + (140 - c) * 0.28); x.lineTo(b, c); x.lineTo(b + (b - a) * 0.28, c + (140 - c) * 0.28); x.fill(); }; pk(-20, 70, 40, '#6a7a8a', '#f6f8fa'); pk(80, 170, 30, '#58687a', '#ffffff'); pk(150, 220, 70, '#7a8a96', '#eef2f4'); x.fillStyle = grad(140, S, ['#5a8aa6', '#2f5a72']); x.fillRect(0, 140, S, S - 140); x.globalAlpha = 0.3; x.save(); x.translate(0, 280); x.scale(1, -1); pk(80, 170, 30, '#58687a', '#ffffff'); x.restore(); x.globalAlpha = 1; hills(232, 6, '#3f6a3a', 0.05, 1); },
    () => { x.fillStyle = '#efe6d2'; x.fillRect(0, 0, S, S); disc(92, 100, 54, '#d8402e'); disc(170, 160, 40, '#2a5a9a'); x.fillStyle = '#f2c23a'; x.fillRect(130, 40, 80, 50); x.strokeStyle = '#1a1a1a'; x.lineWidth = 5; for (const [a, b, c, d] of [[20, 200, 236, 200], [150, 20, 150, 236], [20, 30, 120, 230]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); } },
    () => { x.fillStyle = grad(0, S, ['#f0d9a8', '#e8b86a']); x.fillRect(0, 0, S, S); hills(200, 8, '#a8743a', 0.03, 0); for (let i = 0; i < 7; i++) { const tx = 20 + i * 36 + R() * 10, ty = 120 + R() * 40; x.fillStyle = '#4a3020'; x.fillRect(tx - 3, ty, 6, 90); disc(tx, ty, 22 + R() * 8, ['#d8642a', '#e89a3a', '#b8402a', '#f2c24a'][i % 4]); } },
  ];
  paint.forEach((f, i) => { x.save(); x.translate((i % 4) * S, Math.floor(i / 4) * S); x.beginPath(); x.rect(0, 0, S, S); x.clip(); f(); x.globalAlpha = 0.07; for (let k = 0; k < 500; k++) { x.fillStyle = R() < 0.5 ? '#000' : '#fff'; x.fillRect(R() * S, R() * S, 2 + R() * 7, 1.2); } x.globalAlpha = 1; x.restore(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/* asfalto: grano fino, parches de arreglos, grietas y manchas de aceite (se repite cada 9 m sin costuras) */
function asphaltTex() {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true });
  let sd = 4242; const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const wrap = (fn) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); fn(); x.restore(); } };
  x.fillStyle = '#a6a4a0'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) { const cx = R() * S, cy = R() * S, r = 60 + R() * 220, l = R() < 0.5; const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, l ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); wrap(() => { x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); }); }
  for (let i = 0; i < 5; i++) { const px = R() * S, py = R() * S, w = 90 + R() * 260, h = 60 + R() * 160, c = R() < 0.5 ? 'rgba(20,20,22,0.16)' : 'rgba(255,255,255,0.05)'; wrap(() => { x.fillStyle = c; x.fillRect(px, py, w, h); x.strokeStyle = 'rgba(10,10,12,0.25)'; x.lineWidth = 2; x.strokeRect(px, py, w, h); }); }
  for (let i = 0; i < 12; i++) { const cx = R() * S, cy = R() * S, r = 18 + R() * 50; wrap(() => { x.save(); x.translate(cx, cy); x.scale(1, 0.55 + R() * 0.4); const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(10,10,14,0.22)'); g.addColorStop(1, 'rgba(10,10,14,0)'); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); x.restore(); }); }
  const img = x.getImageData(0, 0, S, S), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * 46 + (R() < 0.04 ? 40 : 0) - (R() < 0.04 ? 34 : 0); d[i] += n; d[i + 1] += n; d[i + 2] += n * 1.02; }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < 26; i++) { let px = R() * S, py = R() * S, a = R() * 6.28; const pts = [[px, py]]; for (let k = 0, n = 8 + R() * 30; k < n; k++) { a += (R() - 0.5) * 1.1; px += Math.cos(a) * 7; py += Math.sin(a) * 7; pts.push([px, py]); }
    const lw = 0.8 + R() * 1.6; wrap(() => { x.strokeStyle = 'rgba(28,28,30,0.75)'; x.lineWidth = lw; x.beginPath(); pts.forEach(([u, v], k) => (k ? x.lineTo(u, v) : x.moveTo(u, v))); x.stroke(); }); }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const hd = x.getImageData(0, 0, S, S).data, nc = document.createElement('canvas'); nc.width = nc.height = S; const nx = nc.getContext('2d'), ni = nx.createImageData(S, S), nd = ni.data;
  const L = (u, v) => hd[(((v + S) % S) * S + ((u + S) % S)) * 4];
  for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) { const dx = (L(u - 1, v) - L(u + 1, v)) / 255 * 2.2, dy = (L(u, v - 1) - L(u, v + 1)) / 255 * 2.2, il = 1 / Math.hypot(dx, dy, 1), o = (v * S + u) * 4; nd[o] = (dx * il * 0.5 + 0.5) * 255; nd[o + 1] = (dy * il * 0.5 + 0.5) * 255; nd[o + 2] = (il * 0.5 + 0.5) * 255; nd[o + 3] = 255; }
  nx.putImageData(ni, 0, 0);
  const nmap = new THREE.CanvasTexture(nc); nmap.wrapS = nmap.wrapT = THREE.RepeatWrapping; nmap.anisotropy = 8;
  return { map, nmap };
}
const ART_G = new Map();
function artGeo(i, w, h) {
  const key = i + ':' + w.toFixed(2) + ':' + h.toFixed(2); let g = ART_G.get(key); if (g) return g;
  g = new THREE.PlaneGeometry(w, h);
  const c = i % 8, u0 = (c % 4) / 4, v0 = c < 4 ? 0.5 : 0, a = w / h, du = a >= 1 ? 1 : a, dv = a >= 1 ? 1 / a : 1, uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + (0.5 + (uv.getX(k) - 0.5) * du) * 0.25, v0 + (0.5 + (uv.getY(k) - 0.5) * dv) * 0.5);
  ART_G.set(key, g); return g;
}
const BOXG = new THREE.BoxGeometry(1, 1, 1);
function card(w, h, atlas, pos, rot, center, upBias = 0.35) {
  const g = new THREE.PlaneGeometry(w, h).toNonIndexed();
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5 + (atlas ? 0.5 : 0));
  g.applyMatrix4(new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1)));
  const n = g.attributes.normal; _v.subVectors(pos, center); _v.y += upBias * _v.length() + upBias; _v.normalize();
  for (let i = 0; i < n.count; i++) n.setXYZ(i, _v.x, _v.y, _v.z);
  return g;
}
export const impU = { uLod: { value: 250 }, uCell: { value: TREE_CELL } };
let IMP = null;
function impostorAtlas() {
  const C = 256, cols = 3, rows = 2, rt = new THREE.WebGLRenderTarget(C * cols, C * rows, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const sc = new THREE.Scene(); sc.add(new THREE.AmbientLight(0xffffff, Math.PI * 1.04));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300), meta = [];
  const prevRT = renderer.getRenderTarget(), prevAC = renderer.autoClear, pc = new THREE.Color(); renderer.getClearColor(pc); const pa = renderer.getClearAlpha();
  const prevSM = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x34482a, 0); renderer.clear(); renderer.autoClear = false;
  const bb = new THREE.Box3(), sz = new THREE.Vector3(), ct = new THREE.Vector3();
  for (let i = 0; i < cols * rows; i++) {
    const kind = [0, 1, 2][i % 3], tb = { bark: new Batch(M.bark, { uv: 0.8 }), leaves: new Batch(M.leaves) }, grp = new THREE.Group();
    addTree(tb, 0, 0, 0, kind, 1); tb.bark.build(grp); tb.leaves.build(grp); sc.add(grp);
    bb.setFromObject(grp); bb.getSize(sz); bb.getCenter(ct);
    const w = Math.max(sz.x, sz.z) * 1.04, h = sz.y * 1.02;
    cam.left = -w / 2; cam.right = w / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.position.set(ct.x, ct.y, ct.z + 120); cam.lookAt(ct.x, ct.y, ct.z); cam.updateProjectionMatrix();
    const cx = (i % cols) * C, cy = Math.floor(i / cols) * C;
    rt.viewport.set(cx, cy, C, C); rt.scissor.set(cx, cy, C, C); rt.scissorTest = true;
    renderer.setRenderTarget(rt); renderer.render(sc, cam);
    meta.push({ kind, w, h, y0: ct.y - h / 2, u0: cx / (C * cols), u1: (cx + C) / (C * cols), v0: cy / (C * rows), v1: (cy + C) / (C * rows) });
    sc.remove(grp); tb.bark.dispose(); tb.leaves.dispose();
  }
  rt.viewport.set(0, 0, C * cols, C * rows); rt.scissor.set(0, 0, C * cols, C * rows); rt.scissorTest = false;
  renderer.setRenderTarget(prevRT); renderer.autoClear = prevAC; renderer.setClearColor(pc, pa); renderer.shadowMap.enabled = prevSM;
  M.timp.map = rt.texture; M.timp.needsUpdate = true;
  return meta;
}
function impostor(B, kind, x, y, z, s, tint) {
  if (!IMP) IMP = impostorAtlas();
  const opts = IMP.filter((m) => m.kind === kind), m = opts[Math.floor(rng() * opts.length)], w = m.w * s, h = m.h * s, by = m.y0 * s;
  const g = new THREE.BufferGeometry(), P = [], N = [], U = [];
  for (const [cx, cy, u, v] of [[-w / 2, by, m.u0, m.v0], [w / 2, by, m.u1, m.v0], [w / 2, by + h, m.u1, m.v1], [-w / 2, by, m.u0, m.v0], [w / 2, by + h, m.u1, m.v1], [-w / 2, by + h, m.u0, m.v1]]) { P.push(x, y, z); N.push(cx, cy, 0); U.push(u, v); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return B.add(g, null, tint, 0, { x, z });
}
export function addTree(B, x, y, z, kind, s) {
  const R = [], AT = { x, z }, tbk = B.tbark || B.bark, tlv = B.tleaves || B.leaves, imp = B.timp;
  const leafTint = () => new THREE.Color().setRGB(0.82 + rng() * 0.25, 0.88 + rng() * 0.2, 0.75 + rng() * 0.2);
  if (kind === 0) {
    const H = (4.2 + rng() * 1.8) * s, bend = (rng() - 0.5) * 0.6;
    const tr = new THREE.CylinderGeometry(0.15 * s, 0.32 * s, H, 9, 6); tr.translate(0, H / 2, 0);
    const tp = tr.attributes.position; for (let i = 0; i < tp.count; i++) { const t = tp.getY(i) / H; tp.setX(i, tp.getX(i) + bend * t * t * s); }
    tr.computeVertexNormals();
    R.push(tbk.add(tr, mtx(x, y, z), 0xffffff, 0.8, AT));
    const centers = [new THREE.Vector3(bend * s, H + 0.5 * s, 0)];
    const nb = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + rng(), y0 = H * (0.55 + rng() * 0.25), len = (1.7 + rng() * 0.8) * s, tilt = 0.7 + rng() * 0.3;
      const br = new THREE.CylinderGeometry(0.05 * s, 0.12 * s, len, 6); br.translate(0, len / 2, 0);
      const bm = mtx(x + bend * s * (y0 / H) ** 2, y + y0, z, 0, a, tilt);
      R.push(tbk.add(br, bm, 0xffffff, 0.8, AT));
      centers.push(new THREE.Vector3(0, len, 0).applyMatrix4(mtx(bend * s * (y0 / H) ** 2, y0, 0, 0, a, tilt)));
    }
    const crown = new THREE.Vector3(); centers.forEach((c) => crown.add(c)); crown.divideScalar(centers.length);
    const leaves = [];
    for (const c of centers) {
      const cr = (1.35 + rng() * 0.5) * s, n = 15 + Math.floor(rng() * 6);
      for (let i = 0; i < n; i++) {
        _v.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(cr * Math.cbrt(rng()) * 0.85);
        const p = c.clone().add(_v); _e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
        leaves.push(card(1.8 * s, 1.8 * s, 0, p, _e, crown));
      }
    }
    const lg = mergeGeometries(leaves, false); lg.applyMatrix4(mtx(x, y, z));
    { const t = leafTint(); R.push(tlv.add(lg, null, t, undefined, AT)); if (imp) R.push(impostor(imp, 0, x, y, z, s, t)); }
    return { ranges: R, trunkR: 0.3 * s, crownY: y + H, crownR: 2.2 * s, height: H + 2 * s, cx: x + bend * s, cz: z };
  }
  if (kind === 2) {
    const H = (11 + rng() * 4) * s;
    const tr = new THREE.CylinderGeometry(0.1 * s, 0.3 * s, H * 0.92, 9, 4); tr.translate(0, H * 0.46, 0);
    R.push(tbk.add(tr, mtx(x, y, z), 0xd8d0c4, 0.8, AT));
    const leaves = [], axis = new THREE.Vector3(0, H * 0.6, 0);
    for (let i = 0; i < 80; i++) {
      const t = 0.2 + rng() * 0.82, rr = 1.7 * s * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95)), 0.75) * (0.4 + rng() * 0.6), a = rng() * 6.283;
      const p = new THREE.Vector3(Math.cos(a) * rr, H * t, Math.sin(a) * rr); _e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
      leaves.push(card(1.5 * s, 1.5 * s, 0, p, _e, new THREE.Vector3(0, p.y, 0), 0.15));
    }
    const lg = mergeGeometries(leaves, false); lg.applyMatrix4(mtx(x, y, z));
    { const t = new THREE.Color().setRGB(0.78 + rng() * 0.15, 0.92 + rng() * 0.12, 0.62 + rng() * 0.15); R.push(tlv.add(lg, null, t, undefined, AT)); if (imp) R.push(impostor(imp, 2, x, y, z, s, t)); }
    return { ranges: R, trunkR: 0.3 * s, crownY: y + H * 0.6, crownR: 1.6 * s, height: H, cx: x, cz: z };
  }
  const H = (7.5 + rng() * 3) * s;
  const tr = new THREE.CylinderGeometry(0.09 * s, 0.33 * s, H, 9, 4); tr.translate(0, H / 2, 0);
  R.push(tbk.add(tr, mtx(x, y, z), 0xffffff, 0.8, AT));
  const leaves = [], L = 8, center = new THREE.Vector3(0, H * 0.6, 0);
  for (let l = 0; l < L; l++) {
    const t = l / L, yy = H * (0.22 + t * 0.74), rr = (1 - t) * 2.7 * s + 0.5, k = 7 + Math.floor((1 - t) * 4);
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + rng() * 0.5 + l;
      const g = new THREE.PlaneGeometry(rr * 1.35, rr * 0.75).toNonIndexed();
      const uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) uv.setX(q, uv.getX(q) * 0.5 + 0.5);
      g.rotateX(-Math.PI / 2); g.translate(rr * 0.62, 0, 0); g.rotateZ(-0.32 - rng() * 0.2); g.rotateY(a); g.translate(0, yy, 0);
      const n = g.attributes.normal; _v.set(Math.cos(a), 0.9, -Math.sin(a)).normalize();
      for (let q = 0; q < n.count; q++) n.setXYZ(q, _v.x, _v.y, _v.z);
      leaves.push(g);
    }
  }
  for (let i = 0; i < 2; i++) leaves.push(card(1.6 * s, 1.6 * s, 1, new THREE.Vector3(0, H + 0.3, 0), new THREE.Euler(0, i * Math.PI / 2, Math.PI / 2), center));
  const lg = mergeGeometries(leaves, false); lg.applyMatrix4(mtx(x, y, z));
  { const t = leafTint(); R.push(tlv.add(lg, null, t, undefined, AT)); if (imp) R.push(impostor(imp, 1, x, y, z, s, t)); }
  return { ranges: R, trunkR: 0.3 * s, crownY: y + H * 0.55, crownR: 2.0 * s, height: H, cx: x, cz: z };
}
export function addBush(B, x, y, z, s) {
  const leaves = [], c = new THREE.Vector3(0, 0.5 * s, 0);
  for (let i = 0; i < 10; i++) { _v.set(rng() - 0.5, rng() * 0.5, rng() - 0.5).multiplyScalar(1.4 * s); const p = c.clone().add(_v); _e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28); leaves.push(card(1.3 * s, 1.3 * s, 0, p, _e, c, 0.8)); }
  const g = mergeGeometries(leaves, false); g.applyMatrix4(mtx(x, y, z));
  B.leaves.add(g, null, new THREE.Color().setRGB(0.75 + rng() * 0.2, 0.85 + rng() * 0.15, 0.6 + rng() * 0.2));
}
function vn3(x, y, z) { return (Math.sin(x * 1.7 + y * 9.1 + z * 4.3) * Math.cos(x * 3.1 - z * 2.3 + y * 1.3) + Math.sin(y * 5.3 + z * 7.1 - x * 2.9) * 0.5) / 1.5; }
export function addRock(B, x, y, z, sx, sy, sz, rot) {
  let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, o = rng() * 100;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const k = 1 + vn3(_v.x * 1.3 + o, _v.y * 1.3, _v.z * 1.3) * 0.22 + vn3(_v.x * 3.7, _v.y * 3.7 + o, _v.z * 3.7) * 0.08;
    _v.multiplyScalar(k); if (_v.y < -0.35) _v.y = -0.35 + (_v.y + 0.35) * 0.25;
    p.setXYZ(i, _v.x * sx, _v.y * sy, _v.z * sz);
  }
  g.computeVertexNormals();
  const tint = new THREE.Color().setRGB(0.58 + rng() * 0.14, 0.57 + rng() * 0.12, 0.55 + rng() * 0.12);
  return [B.rock.add(g, mtx(x, y, z, 0, rot), tint, 0.55)];
}
/* ---------- casas con interior: todo se arma en coordenadas locales (frente = +z) ---------- */
const _cv = new THREE.Vector3();
function aabbOf(m) {
  const a = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 };
  for (let i = 0; i < 8; i++) {
    _cv.set(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).applyMatrix4(m);
    if (_cv.x < a.minX) a.minX = _cv.x; if (_cv.x > a.maxX) a.maxX = _cv.x;
    if (_cv.y < a.minY) a.minY = _cv.y; if (_cv.y > a.maxY) a.maxY = _cv.y;
    if (_cv.z < a.minZ) a.minZ = _cv.z; if (_cv.z > a.maxZ) a.maxZ = _cv.z;
  }
  return a;
}
const INT_PAINT = [0xf1ebe0, 0xe9dfcf, 0xdfe5e0, 0xf3e4d4, 0xdde3ea, 0xece6d8, 0xe6d9c9, 0xd9e2d3];
const FABRIC = [0x5f7382, 0x8a3a32, 0x5a6b4a, 0xb59b74, 0x3c4a5e, 0x7a6a8e, 0xc8b8a0, 0x2f3b36, 0x9a6a4a, 0x4a5a6a];
const BOOKS = [0x8a2f2a, 0x2f4f7a, 0x3d6a3a, 0xc9a24a, 0x5a3a6a, 0xd8d0c0, 0x2a2a2a, 0xa0522d, 0x6a7a8a, 0xb84a3a];
const ART = [0x3a6a8a, 0xc98a3a, 0x6a8a4a, 0x8a4a6a, 0xd8b060, 0x2a4a5a, 0xa85a3a];
class Kit {
  constructor(B, x, y, z, ry) { this.B = B; this.base = mtx(x, y, z, 0, ry, 0); this.cur = this.base; this.solids = []; this.regions = []; this.rooms = []; }
  bx(bat, x0, x1, y0, y1, z0, z1, col, uv, kind) {
    const m = mtx((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, Math.max(0.002, x1 - x0), Math.max(0.002, y1 - y0), Math.max(0.002, z1 - z0)).premultiply(this.cur);
    if (bat) bat.add(BOXG, m, col, uv);
    if (kind) { const a = aabbOf(m); a.k = kind; this.solids.push(a); }
  }
  g(bat, geo, lx, ly, lz, sx = 1, sy = 1, sz = 1, col, uv, rx = 0, ry = 0, rz = 0) { bat.add(geo, mtx(lx, ly, lz, rx, ry, rz, sx, sy, sz).premultiply(this.cur), col, uv); }
  at(lx, ly, lz, q, fn) { const prev = this.cur; this.cur = mtx(lx, ly, lz, 0, q * Math.PI / 2, 0).premultiply(prev); fn(); this.cur = prev; }
  w(lx, ly, lz) { return new THREE.Vector3(lx, ly, lz).applyMatrix4(this.cur); }
  wb(x0, x1, y0, y1, z0, z1) { return aabbOf(mtx((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0).premultiply(this.cur)); }
  /* muro recto con vanos. axis 'x': corre en x a z=c; 'z': corre en z a x=c. sk: {ext,int,side} o {both} */
  wall(axis, c, a0, a1, y0, y1, t, sk, ops = [], deco = {}) {
    const P = (p0, p1, h0, h1, q0, q1, sd, kind) => axis === 'x' ? this.bx(sd && sd.b, p0, p1, h0, h1, q0, q1, sd && sd.c, sd && sd.u, kind) : this.bx(sd && sd.b, q0, q1, h0, h1, p0, p1, sd && sd.c, sd && sd.u, kind);
    const pieces = []; ops = ops.slice().sort((p, q) => p.a0 - q.a0);
    const cols = [];
    for (const o of ops) { const l = cols[cols.length - 1]; if (l && o.a0 < l.a1 - 0.001) { l.a1 = Math.max(l.a1, o.a1); l.ops.push(o); } else cols.push({ a0: o.a0, a1: o.a1, ops: [o] }); }
    let a = a0;
    for (const col of cols) {
      if (col.a0 > a + 0.001) pieces.push([a, col.a0, y0, y1]);
      let yy = y0;
      for (const o of col.ops.slice().sort((p, q) => p.y0 - q.y0)) {
        if (o.y0 > yy + 0.001) pieces.push([col.a0, col.a1, yy, o.y0]);
        if (o.a0 > col.a0 + 0.001) pieces.push([col.a0, o.a0, o.y0, o.y1]);
        if (o.a1 < col.a1 - 0.001) pieces.push([o.a1, col.a1, o.y0, o.y1]);
        yy = Math.max(yy, o.y1);
      }
      if (yy < y1 - 0.001) pieces.push([col.a0, col.a1, yy, y1]);
      a = Math.max(a, col.a1);
    }
    if (a < a1 - 0.001) pieces.push([a, a1, y0, y1]);
    const q0 = c - t / 2, q1 = c + t / 2;
    for (const [p0, p1, h0, h1] of pieces) {
      P(p0, p1, h0, h1, q0, q1, null, 'wall');
      if (sk.both) P(p0, p1, h0, h1, q0, q1, sk.both, null);
      else { const sd = sk.side; P(p0, p1, h0, h1, sd > 0 ? c : q0, sd > 0 ? q1 : c, sk.ext, null); P(p0, p1, h0, h1, sd > 0 ? q0 : c, sd > 0 ? c : q1, sk.int, null); }
    }
    for (const o of ops) this.opening(axis, c, t, o, sk.both ? 0 : sk.side, deco);
  }
  opening(axis, c, t, o, side, deco) {
    const B = this.B, trim = deco.trim ?? 0xf0ede6;
    const P = (p0, p1, h0, h1, q0, q1, bat, col, uv, kind) => axis === 'x' ? this.bx(bat, p0, p1, h0, h1, q0, q1, col, uv, kind) : this.bx(bat, q0, q1, h0, h1, p0, p1, col, uv, kind);
    const q0 = c - t / 2, q1 = c + t / 2, fr = 0.07;
    if (o.t === 'win') {
      P(o.a0, o.a1, o.y0, o.y1, q0, q1, null, 0, 0, 'block');
      P(o.a0, o.a1, o.y0, o.y0 + fr, q0 + 0.02, q1 - 0.02, B.paintFlat, trim);
      P(o.a0, o.a1, o.y1 - fr, o.y1, q0 + 0.02, q1 - 0.02, B.paintFlat, trim);
      P(o.a0, o.a0 + fr, o.y0, o.y1, q0 + 0.02, q1 - 0.02, B.paintFlat, trim);
      P(o.a1 - fr, o.a1, o.y0, o.y1, q0 + 0.02, q1 - 0.02, B.paintFlat, trim);
      const am = (o.a0 + o.a1) / 2, ym = o.y0 + (o.y1 - o.y0) * 0.64;
      P(am - 0.025, am + 0.025, o.y0, o.y1, c - 0.035, c + 0.035, B.paintFlat, trim);
      P(o.a0, o.a1, ym - 0.025, ym + 0.025, c - 0.035, c + 0.035, B.paintFlat, trim);
      P(o.a0 + fr, o.a1 - fr, o.y0 + fr, o.y1 - fr, c - 0.008, c + 0.008, B.glassT);
      if (B.winGlow && side && rng() < 0.7) { const cg = c - side * 0.1, wc = rng() < 0.12 ? 0x7f9cff : rng() < 0.55 ? 0xffb868 : 0xffd9a8; P(o.a0 + fr, o.a1 - fr, o.y0 + fr, o.y1 - fr, cg - 0.002, cg + 0.002, B.winGlow, wc); }
      if (side) {
        const e = side > 0 ? q1 : q0, sd = side, ii = side > 0 ? q0 : q1;
        P(o.a0 - 0.1, o.a1 + 0.1, o.y0 - 0.07, o.y0, sd > 0 ? e - 0.03 : e - 0.15, sd > 0 ? e + 0.15 : e + 0.03, B.concrete, 0xd8d3ca, 0.5);
        P(o.a0 - 0.05, o.a1 + 0.05, o.y0 - 0.035, o.y0, sd > 0 ? ii - 0.07 : ii - 0.01, sd > 0 ? ii + 0.01 : ii + 0.07, B.paintFlat, trim);
        if (o.shutter) for (const s2 of [-1, 1]) { const ax = s2 < 0 ? o.a0 - 0.6 : o.a1; P(ax, ax + 0.6, o.y0 - 0.02, o.y1 + 0.02, sd > 0 ? e : e - 0.05, sd > 0 ? e + 0.05 : e, B.wood, o.shutter, 0.6); }
        if (o.bars) for (let k = 1; k < 6; k++) { const ax = o.a0 + (o.a1 - o.a0) * k / 6; P(ax - 0.012, ax + 0.012, o.y0, o.y1, sd > 0 ? e + 0.06 : e - 0.085, sd > 0 ? e + 0.085 : e - 0.06, B.chrome); }
        if (o.curtain) for (const s2 of [-1, 1]) { const ax = s2 < 0 ? o.a0 - 0.32 : o.a1 - 0.08; P(ax, ax + 0.4, o.y0 - 0.25, o.y1 + 0.2, sd > 0 ? ii - 0.12 : ii + 0.04, sd > 0 ? ii - 0.04 : ii + 0.12, B.paintFlat, o.curtain); }
      }
    } else {
      P(o.a0 - 0.07, o.a0, o.y0, o.y1 + 0.07, q0 - 0.015, q1 + 0.015, B.paintFlat, trim);
      P(o.a1, o.a1 + 0.07, o.y0, o.y1 + 0.07, q0 - 0.015, q1 + 0.015, B.paintFlat, trim);
      P(o.a0 - 0.07, o.a1 + 0.07, o.y1, o.y1 + 0.08, q0 - 0.015, q1 + 0.015, B.paintFlat, trim);
      if (o.t === 'door') {
        const inS = side ? -side : 1, f0 = inS > 0 ? q1 : q0;
        const leaf = (hinge, wdt, dir) => {
          const L0 = inS > 0 ? f0 : f0 - wdt, L1 = inS > 0 ? f0 + wdt : f0, ha = dir > 0 ? hinge : hinge - 0.05;
          P(ha, ha + 0.05, o.y0 + 0.01, o.y1 - 0.02, L0, L1, B.wood, o.leaf ?? 0x7a4a2a, 0.6);
          const kq = inS > 0 ? L1 - 0.1 : L0 + 0.1; P(ha - 0.03, ha + 0.08, o.y0 + 1.02, o.y0 + 1.08, kq - 0.03, kq + 0.03, B.chrome);
        };
        const wd = o.a1 - o.a0 - 0.04;
        if (o.double) { leaf(o.a0 + 0.02, wd / 2, 1); leaf(o.a1 - 0.02, wd / 2, -1); } else leaf(o.a0 + 0.02, wd, 1);
      }
    }
  }
  /* ventana falsa sobre la fachada (para la franja superior) */
  fakeWin(axis, c, side, a, y, w, h, trim, shutter) {
    const B = this.B, e = c + side * 0.0, o0 = side > 0 ? e : e - 0.07, o1 = side > 0 ? e + 0.07 : e;
    const P = (p0, p1, h0, h1, q0, q1, bat, col, uv) => axis === 'x' ? this.bx(bat, p0, p1, h0, h1, q0, q1, col, uv) : this.bx(bat, q0, q1, h0, h1, p0, p1, col, uv);
    P(a - w / 2 - 0.08, a + w / 2 + 0.08, y - h / 2 - 0.08, y + h / 2 + 0.08, side > 0 ? e : e - 0.04, side > 0 ? e + 0.04 : e, B.paintFlat, trim);
    P(a - w / 2, a + w / 2, y - h / 2, y + h / 2, side > 0 ? e + 0.035 : e - 0.055, side > 0 ? e + 0.055 : e - 0.035, B.glass);
    if (B.winGlow && rng() < 0.55) P(a - w / 2, a + w / 2, y - h / 2, y + h / 2, side > 0 ? e + 0.057 : e - 0.061, side > 0 ? e + 0.061 : e - 0.057, B.winGlow, rng() < 0.2 ? 0x8aa6ff : rng() < 0.6 ? 0xffb868 : 0xffe2b8);
    P(a - 0.025, a + 0.025, y - h / 2, y + h / 2, o0, o1, B.paintFlat, trim);
    P(a - w / 2, a + w / 2, y + h * 0.14 - 0.025, y + h * 0.14 + 0.025, o0, o1, B.paintFlat, trim);
    P(a - w / 2 - 0.1, a + w / 2 + 0.1, y - h / 2 - 0.15, y - h / 2 - 0.08, side > 0 ? e - 0.02 : e - 0.16, side > 0 ? e + 0.16 : e + 0.02, B.concrete, 0xd8d3ca, 0.5);
    if (shutter) for (const s2 of [-1, 1]) { const ax = s2 < 0 ? a - w / 2 - 0.62 : a + w / 2 + 0.02; P(ax, ax + 0.6, y - h / 2, y + h / 2, side > 0 ? e : e - 0.05, side > 0 ? e + 0.05 : e, B.wood, shutter, 0.6); }
  }
  room(x0, x1, z0, z1, F, path, name) { const r = { x0, x1, z0, z1, F, name }; this.rooms.push(r); if (path) { const a = this.wb(x0, x1, F - 0.6, F + 2.9, z0, z1); a.path = path; a.name = name; this.regions.push(a); } return r; }
  /* puntos libres de un ambiente para cofres y botín (en coordenadas del mundo) */
  spots(r, n, lane = 1.05, gap = 0.55) {
    const out = [], furn = this.solids.filter((s) => s.k === 'furn' || s.k === 'wall' || s.k === 'block');
    const cand = [];
    for (let lz = r.z0 + 0.7; lz <= r.z1 - 0.7; lz += 0.55) for (let lx = r.x0 + 0.7; lx <= r.x1 - 0.7; lx += 0.55) {
      if (Math.abs(lx) < lane && r.lane !== false) continue;
      const p = this.w(lx, r.F, lz);
      if (furn.some((s) => p.x > s.minX - gap && p.x < s.maxX + gap && p.z > s.minZ - gap && p.z < s.maxZ + gap && s.maxY > p.y + 0.05 && s.minY < p.y + 1.8)) continue;
      cand.push({ x: p.x, y: p.y, z: p.z, lx, lz });
    }
    for (let i = 0; i < n && cand.length; i++) {
      let k = Math.floor(rng() * cand.length), c = cand[k];
      out.push(c);
      for (let j = cand.length - 1; j >= 0; j--) if (Math.hypot(cand[j].x - c.x, cand[j].z - c.z) < 1.8) cand.splice(j, 1);
    }
    return out;
  }
}

/* ---------- muebles (origen en el piso, el frente mira a +z, la espalda contra la pared en -z) ---------- */
const FURN = {
  sofa(K, w = 2.1, col = pick(FABRIC)) {
    const B = K.B, d = 0.92, lt = new THREE.Color(col).multiplyScalar(1.12);
    K.bx(null, -w / 2, w / 2, 0, 0.84, -d / 2, d / 2, 0, 0, 'furn');
    K.bx(B.wood, -w / 2 + 0.06, w / 2 - 0.06, 0, 0.1, -d / 2 + 0.06, d / 2 - 0.06, 0x2e221a, 0.6);
    K.bx(B.paintFlat, -w / 2, w / 2, 0.1, 0.4, -d / 2, d / 2 - 0.02, col);
    for (const s2 of [-1, 1]) K.bx(B.paintFlat, s2 > 0 ? w / 2 - 0.19 : -w / 2, s2 > 0 ? w / 2 : -w / 2 + 0.19, 0.4, 0.64, -d / 2, d / 2, col);
    K.bx(B.paintFlat, -w / 2 + 0.19, w / 2 - 0.19, 0.4, 0.84, -d / 2, -d / 2 + 0.2, col);
    const n = w > 1.5 ? (w > 2.3 ? 3 : 2) : 1, cw = (w - 0.38) / n;
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + 0.19 + i * cw;
      K.bx(B.paintFlat, x0 + 0.015, x0 + cw - 0.015, 0.4, 0.55, -d / 2 + 0.2, d / 2 - 0.03, lt);
      K.bx(B.paintFlat, x0 + 0.03, x0 + cw - 0.03, 0.55, 0.9, -d / 2 + 0.2, -d / 2 + 0.36, lt);
    }
    if (rng() < 0.6) K.bx(B.paintFlat, -w / 2 + 0.25, -w / 2 + 0.62, 0.55, 0.88, -d / 2 + 0.36, -d / 2 + 0.5, pick(FABRIC));
  },
  armchair(K, col) { FURN.sofa(K, 0.95, col); },
  coffeeTable(K, w = 1.1, d = 0.6) {
    const B = K.B, wc = pick([0x6b4a32, 0x3a2a20, 0x8a6a4a]);
    K.bx(null, -w / 2, w / 2, 0, 0.44, -d / 2, d / 2, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0.4, 0.44, -d / 2, d / 2, wc, 0.6);
    K.bx(B.wood, -w / 2 + 0.06, w / 2 - 0.06, 0.1, 0.13, -d / 2 + 0.06, d / 2 - 0.06, wc, 0.6);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * (w / 2 - 0.08) - 0.025, sx * (w / 2 - 0.08) + 0.025, 0, 0.4, sz * (d / 2 - 0.08) - 0.025, sz * (d / 2 - 0.08) + 0.025, wc, 0.6);
    K.bx(B.paintFlat, -0.2, 0.12, 0.44, 0.47, -0.12, 0.12, pick(BOOKS));
    K.g(B.plastic, CYL, 0.3, 0.52, 0.05, 0.07, 0.16, 0.07, pick([0xe8e0d0, 0x3a6a8a, 0x8a3a2a]));
  },
  chair(K, wc = 0x6b4a32) {
    const B = K.B;
    K.bx(B.wood, -0.22, 0.22, 0.43, 0.47, -0.2, 0.22, wc, 0.6);
    K.bx(B.wood, -0.22, 0.22, 0.47, 0.95, -0.22, -0.18, wc, 0.6);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * 0.19 - 0.02, sx * 0.19 + 0.02, 0, 0.43, sz * 0.19 - 0.02, sz * 0.19 + 0.02, wc, 0.6);
  },
  table(K, w = 1.5, d = 0.85, chairs = 4, wc = pick([0x6b4a32, 0x4a3426, 0x8a6a4a, 0x3a2a20])) {
    const B = K.B;
    K.bx(null, -w / 2, w / 2, 0, 0.78, -d / 2 - (chairs > 0 ? 0.4 : 0), d / 2 + (chairs > 0 ? 0.4 : 0), 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0.74, 0.78, -d / 2, d / 2, wc, 0.6);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * (w / 2 - 0.08) - 0.035, sx * (w / 2 - 0.08) + 0.035, 0, 0.74, sz * (d / 2 - 0.08) - 0.035, sz * (d / 2 - 0.08) + 0.035, wc, 0.6);
    const per = Math.max(1, Math.round(chairs / 2)), cw = w / per;
    for (let i = 0; i < chairs; i++) {
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), cx = -w / 2 + cw * (k + 0.5);
      K.at(cx, 0, side * (d / 2 + 0.12), side > 0 ? 2 : 0, () => FURN.chair(K, wc));
    }
    if (rng() < 0.7) { K.g(B.plastic, CYL, (rng() - 0.5) * w * 0.3, 0.86, 0, 0.09, 0.16, 0.09, pick([0xe8e0d0, 0x2f5a7a, 0xa85a3a])); }
  },
  tv(K, w = 1.6) {
    const B = K.B;
    K.bx(null, -w / 2, w / 2, 0, 1.3, -0.24, 0.24, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0, 0.5, -0.22, 0.22, pick([0x2e2622, 0x6b4a32, 0xe8e2d6]), 0.6);
    K.bx(B.paintFlat, -w / 2 + 0.04, -0.02, 0.06, 0.44, 0.215, 0.225, 0x1a1a1a);
    K.bx(B.plastic, -0.12, 0.12, 0.5, 0.54, -0.1, 0.06, 0x141516);
    K.bx(B.plastic, -0.03, 0.03, 0.54, 0.62, -0.05, 0.0, 0x141516);
    K.bx(B.plastic, -w * 0.44, w * 0.44, 0.6, 0.6 + w * 0.5, -0.06, -0.01, 0x101112);
    K.bx(B.glass, -w * 0.43, w * 0.43, 0.61, 0.59 + w * 0.5, -0.012, -0.004);
  },
  bookcase(K, w = 1.0, h = 2.0) {
    const B = K.B, wc = pick([0x5a3e2a, 0x3a2a20, 0x8a6a4a, 0xe8e2d6]), d = 0.34;
    K.bx(null, -w / 2, w / 2, 0, h, -d / 2, d / 2, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0, h, -d / 2, -d / 2 + 0.02, wc, 0.6);
    K.bx(B.wood, -w / 2, -w / 2 + 0.03, 0, h, -d / 2, d / 2, wc, 0.6); K.bx(B.wood, w / 2 - 0.03, w / 2, 0, h, -d / 2, d / 2, wc, 0.6);
    const n = Math.round(h / 0.4);
    for (let i = 0; i <= n; i++) {
      const y = i * (h - 0.03) / n; K.bx(B.wood, -w / 2, w / 2, y, y + 0.03, -d / 2, d / 2, wc, 0.6);
      if (i === n) break;
      let x = -w / 2 + 0.05; const top = (h - 0.03) / n - 0.06;
      while (x < w / 2 - 0.1) {
        const bw = 0.025 + rng() * 0.035, bh = top * (0.65 + rng() * 0.3);
        if (rng() < 0.12) { x += 0.08; continue; }
        K.bx(B.paintFlat, x, x + bw, y + 0.03, y + 0.03 + bh, -d / 2 + 0.04, d / 2 - 0.05 - rng() * 0.04, pick(BOOKS));
        x += bw + 0.004;
      }
    }
  },
  bed(K, w = 1.5, l = 2.0, col = pick(FABRIC)) {
    const B = K.B, wc = pick([0x5a3e2a, 0x8a6a4a, 0x3a2a20, 0xd8cfc0]);
    K.bx(null, -w / 2, w / 2, 0, 0.62, -l / 2, l / 2, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0.1, 0.34, -l / 2, l / 2, wc, 0.6);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * (w / 2 - 0.05) - 0.04, sx * (w / 2 - 0.05) + 0.04, 0, 0.1, sz * (l / 2 - 0.05) - 0.04, sz * (l / 2 - 0.05) + 0.04, wc, 0.6);
    K.bx(B.wood, -w / 2 - 0.03, w / 2 + 0.03, 0, 0.95, -l / 2 - 0.06, -l / 2, wc, 0.6);
    K.bx(B.paintFlat, -w / 2 + 0.04, w / 2 - 0.04, 0.34, 0.54, -l / 2 + 0.02, l / 2 - 0.03, 0xf2efe8);
    K.bx(B.paintFlat, -w / 2 + 0.02, w / 2 - 0.02, 0.5, 0.58, -l / 2 + 0.55, l / 2 - 0.01, col);
    K.bx(B.paintFlat, -w / 2 + 0.02, w / 2 - 0.02, 0.22, 0.58, l / 2 - 0.04, l / 2 - 0.01, col);
    const np = w > 1.1 ? 2 : 1;
    for (let i = 0; i < np; i++) { const cx = np === 1 ? 0 : (i - 0.5) * w * 0.48; K.bx(B.paintFlat, cx - w * 0.21, cx + w * 0.21, 0.54, 0.68, -l / 2 + 0.08, -l / 2 + 0.46, 0xfaf8f2); }
  },
  nightstand(K) {
    const B = K.B, wc = pick([0x5a3e2a, 0x8a6a4a, 0xe8e2d6]);
    K.bx(null, -0.24, 0.24, 0, 0.56, -0.2, 0.2, 0, 0, 'furn');
    K.bx(B.wood, -0.24, 0.24, 0, 0.56, -0.2, 0.2, wc, 0.6);
    K.bx(B.chrome, -0.06, 0.06, 0.38, 0.4, 0.2, 0.215);
    K.g(B.plastic, CYL, 0, 0.62, -0.03, 0.06, 0.12, 0.06, 0x3a3a3a);
    K.g(B.paintFlat, new THREE.CylinderGeometry(0.1, 0.16, 0.2, 14, 1, true), 0, 0.78, -0.03, 1, 1, 1, 0xf2e8d2);
    if (B.winGlow) K.g(B.winGlow, new THREE.SphereGeometry(0.05, 8, 6), 0, 0.76, -0.03, 1, 1, 1, 0xffd9a0);
  },
  wardrobe(K, w = 1.2, h = 2.1) {
    const B = K.B, wc = pick([0x5a3e2a, 0x8a6a4a, 0xe8e2d6, 0x3a2a20]), d = 0.6;
    K.bx(null, -w / 2, w / 2, 0, h, -d / 2, d / 2, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0, h, -d / 2, d / 2, wc, 0.6);
    K.bx(B.paintFlat, -0.006, 0.006, 0.08, h - 0.05, d / 2, d / 2 + 0.006, 0x1a1612);
    for (const s2 of [-1, 1]) K.bx(B.chrome, s2 * 0.06 - 0.012, s2 * 0.06 + 0.012, h * 0.45, h * 0.6, d / 2, d / 2 + 0.03);
    K.bx(B.wood, -w / 2 - 0.02, w / 2 + 0.02, h, h + 0.04, -d / 2, d / 2 + 0.02, wc, 0.6);
  },
  counter(K, w = 2.4, opt = {}) {
    const B = K.B, cab = pick([0xe8e2d6, 0x6a7a6a, 0x3a4a5a, 0xc8b89a, 0x8a5a3a]), d = 0.62;
    K.bx(null, -w / 2, w / 2, 0, 0.92, -d / 2, d / 2, 0, 0, 'furn');
    K.bx(B.paintFlat, -w / 2, w / 2, 0.1, 0.88, -d / 2, d / 2 - 0.04, cab);
    K.bx(B.rubber, -w / 2, w / 2, 0, 0.1, -d / 2, d / 2 - 0.1);
    const n = Math.max(1, Math.round(w / 0.6));
    for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * w / n; K.bx(B.paintFlat, x0 + 0.01, x0 + w / n - 0.01, 0.12, 0.86, d / 2 - 0.04, d / 2 - 0.02, cab); K.bx(B.chrome, x0 + w / n / 2 - 0.08, x0 + w / n / 2 + 0.08, 0.76, 0.78, d / 2 - 0.02, d / 2 + 0.01); }
    K.bx(B.concrete, -w / 2 - 0.02, w / 2 + 0.02, 0.88, 0.93, -d / 2, d / 2 + 0.02, pick([0x3a3836, 0xe8e4dc, 0x6a645c]), 0.5);
    if (w > 1.6) {
      K.bx(B.chrome, -w / 2 + 0.3, -w / 2 + 0.85, 0.9, 0.935, -0.2, 0.18);
      K.bx(B.rubber, -w / 2 + 0.34, -w / 2 + 0.81, 0.92, 0.94, -0.16, 0.14);
      K.g(B.chrome, CYL, -w / 2 + 0.57, 1.05, -0.24, 0.02, 0.25, 0.02);
      K.bx(B.plastic, w / 2 - 0.75, w / 2 - 0.15, 0.93, 0.95, -0.25, 0.25, 0x121314);
      for (const [bx, bz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]]) K.g(B.rubber, CYL, w / 2 - 0.45 + bx, 0.955, bz, 0.08, 0.01, 0.08);
    }
    if (opt.upper) {
      K.bx(B.paintFlat, -w / 2, w / 2, 1.5, 2.2, -d / 2, -d / 2 + 0.34, cab);
      for (let i = 0; i < n; i++) { const x0 = -w / 2 + i * w / n; K.bx(B.chrome, x0 + w / n / 2 - 0.08, x0 + w / n / 2 + 0.08, 1.56, 1.58, -d / 2 + 0.34, -d / 2 + 0.37); }
    }
  },
  fridge(K) {
    const B = K.B, c = pick([0xe9e9e6, 0xb8bcc0, 0x2a2c2e]);
    K.bx(null, -0.36, 0.36, 0, 1.86, -0.34, 0.34, 0, 0, 'furn');
    K.bx(B.plastic, -0.36, 0.36, 0.02, 1.86, -0.34, 0.32, c);
    K.bx(B.plastic, -0.355, 0.355, 1.24, 1.25, 0.32, 0.335, 0x1a1a1a);
    K.bx(B.chrome, 0.26, 0.29, 0.75, 1.15, 0.33, 0.37); K.bx(B.chrome, 0.26, 0.29, 1.32, 1.6, 0.33, 0.37);
  },
  rug(K, w, d, col = pick(FABRIC)) {
    const B = K.B;
    K.bx(B.paintFlat, -w / 2, w / 2, 0.004, 0.016, -d / 2, d / 2, col);
    K.bx(B.paintFlat, -w / 2 + 0.12, w / 2 - 0.12, 0.016, 0.019, -d / 2 + 0.12, d / 2 - 0.12, new THREE.Color(col).multiplyScalar(0.75));
  },
  lamp(K) {
    const B = K.B;
    K.bx(null, -0.2, 0.2, 0, 1.7, -0.2, 0.2, 0, 0, 'furn');
    K.g(B.chrome, CYL, 0, 0.02, 0, 0.18, 0.04, 0.18);
    K.g(B.chrome, CYL, 0, 0.8, 0, 0.015, 1.56, 0.015);
    K.g(B.paintFlat, new THREE.CylinderGeometry(0.16, 0.24, 0.32, 16, 1, true), 0, 1.6, 0, 1, 1, 1, 0xf3ead6);
    K.g(B.glow, new THREE.SphereGeometry(0.06, 8, 6), 0, 1.56, 0, 1, 1, 1, 0xffe2a8);
  },
  plant(K, s = 1) {
    const B = K.B;
    K.bx(null, -0.25 * s, 0.25 * s, 0, 1.0 * s, -0.25 * s, 0.25 * s, 0, 0, 'furn');
    K.g(B.concrete, new THREE.CylinderGeometry(0.22, 0.16, 0.42, 14), 0, 0.21 * s, 0, s, s, s, pick([0xb86a4a, 0xe8e4dc, 0x3a3a3a]), 0.5);
    const p = K.w(0, 0.32 * s, 0); addBush(B, p.x, p.y, p.z, 0.5 * s);
  },
  painting(K, w = 1.0, h = 0.7, col = pick(ART)) {
    const B = K.B, fc = pick([0x3a2a20, 0xc9a24a, 0xe8e2d6, 0x1a1a1a]);
    K.bx(B.wood, -w / 2 - 0.05, w / 2 + 0.05, -h / 2 - 0.05, h / 2 + 0.05, 0, 0.035, fc, 0.6);
    K.bx(B.paintFlat, -w / 2, w / 2, -h / 2, h / 2, 0.035, 0.045, col);
    K.bx(B.paintFlat, -w * 0.3, w * 0.12, -h * 0.25, h * 0.2, 0.045, 0.05, new THREE.Color(col).offsetHSL(0.12, 0, 0.15));
    K.bx(B.paintFlat, w * 0.05, w * 0.38, -h * 0.1, h * 0.35, 0.045, 0.051, new THREE.Color(col).offsetHSL(-0.2, 0, -0.1));
  },
  sideboard(K, w = 1.6) {
    const B = K.B, wc = pick([0x5a3e2a, 0x8a6a4a, 0x3a2a20]);
    K.bx(null, -w / 2, w / 2, 0, 0.86, -0.24, 0.24, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0.1, 0.86, -0.24, 0.22, wc, 0.6);
    K.bx(B.rubber, -w / 2 + 0.05, w / 2 - 0.05, 0, 0.1, -0.2, 0.18);
    for (let i = 0; i < 3; i++) K.bx(B.chrome, -w / 2 + (i + 0.5) * w / 3 - 0.06, -w / 2 + (i + 0.5) * w / 3 + 0.06, 0.62, 0.64, 0.22, 0.24);
    K.g(B.plastic, new THREE.CylinderGeometry(0.06, 0.1, 0.32, 12), -w / 4, 1.02, 0, 1, 1, 1, pick([0x2f5a7a, 0xe8e0d0, 0x8a3a2a]));
  },
  fireplace(K, w = 1.9) {
    const B = K.B;
    K.bx(null, -w / 2, w / 2, 0, 1.25, -0.3, 0.3, 0, 0, 'furn');
    K.bx(B.hbrick, -w / 2, w / 2, 0, 1.15, -0.3, 0.28, 0xffffff, 0.83);
    K.bx(B.rubber, -w * 0.3, w * 0.3, 0.1, 0.8, 0.0, 0.285);
    K.bx(B.concrete, -w / 2 - 0.08, w / 2 + 0.08, 1.15, 1.25, -0.3, 0.36, 0xe8e4dc, 0.5);
    K.bx(B.concrete, -w / 2 - 0.05, w / 2 + 0.05, 0, 0.08, -0.3, 0.55, 0x8a857c, 0.5);
    for (let i = 0; i < 3; i++) K.g(B.bark, CYL, -0.25 + i * 0.25, 0.18, 0.1, 0.06, 0.6, 0.06, 0xffffff, 0.8, 0, 0, Math.PI / 2);
    K.g(B.chrome, CYL, -w * 0.25, 1.33, 0, 0.05, 0.16, 0.05); K.g(B.chrome, CYL, w * 0.25, 1.33, 0, 0.05, 0.16, 0.05);
  },
  piano(K) {
    const B = K.B;
    K.bx(null, -0.8, 0.8, 0, 1.3, -0.35, 0.45, 0, 0, 'furn');
    K.bx(B.plastic, -0.78, 0.78, 0.0, 1.28, -0.32, 0.0, 0x0e0e10);
    K.bx(B.plastic, -0.78, 0.78, 0.62, 0.74, 0.0, 0.3, 0x0e0e10);
    K.bx(B.paintFlat, -0.72, 0.72, 0.74, 0.77, 0.08, 0.28, 0xf4f2ea);
    for (let i = 0; i < 26; i++) { const x = -0.7 + i * 0.054; if (i % 7 === 2 || i % 7 === 6) continue; K.bx(B.plastic, x + 0.03, x + 0.05, 0.77, 0.8, 0.08, 0.2, 0x0e0e10); }
    K.at(0, 0, 0.75, 2, () => { K.bx(B.plastic, -0.4, 0.4, 0.42, 0.5, -0.18, 0.18, 0x0e0e10); });
  },
  billiard(K) {
    const B = K.B;
    K.bx(null, -1.35, 1.35, 0, 0.84, -0.78, 0.78, 0, 0, 'furn');
    K.bx(B.wood, -1.35, 1.35, 0.62, 0.84, -0.78, 0.78, 0x4a2e1e, 0.6);
    K.bx(B.paintFlat, -1.2, 1.2, 0.84, 0.86, -0.63, 0.63, 0x1f6b3a);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * 1.15 - 0.09, sx * 1.15 + 0.09, 0, 0.62, sz * 0.6 - 0.09, sz * 0.6 + 0.09, 0x4a2e1e, 0.6);
    for (let i = 0; i < 7; i++) K.g(B.plastic, new THREE.SphereGeometry(0.03, 10, 8), 0.4 + (i % 3) * 0.06, 0.89, (Math.floor(i / 3) - 1) * 0.07, 1, 1, 1, pick([0xf4f2ea, 0xd8a020, 0x2050a0, 0xb02020, 0x101010, 0x208040]));
    K.g(B.wood, CYL, -0.3, 0.875, 0.2, 0.012, 1.4, 0.012, 0xc8a070, 0.6, 0, 0, Math.PI / 2);
  },
  desk(K, w = 1.4) {
    const B = K.B, wc = pick([0x5a3e2a, 0x8a6a4a, 0x3a2a20]);
    K.bx(null, -w / 2, w / 2, 0, 0.78, -0.35, 0.35, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0.74, 0.78, -0.35, 0.35, wc, 0.6);
    K.bx(B.wood, -w / 2, -w / 2 + 0.45, 0, 0.74, -0.33, 0.33, wc, 0.6);
    K.bx(B.wood, w / 2 - 0.05, w / 2, 0, 0.74, -0.33, 0.33, wc, 0.6);
    K.bx(B.plastic, -0.3, 0.3, 0.86, 1.2, -0.2, -0.17, 0x141516); K.bx(B.plastic, -0.04, 0.04, 0.78, 0.86, -0.2, -0.16, 0x141516);
    K.bx(B.plastic, -0.22, 0.22, 0.78, 0.795, -0.02, 0.14, 0x2a2a2c);
    K.at(0.1, 0, 0.62, 2, () => FURN.chair(K, 0x1e1e20));
  },
  toilet(K) {
    const B = K.B, w = 0xf4f4f0;
    K.bx(null, -0.22, 0.22, 0, 0.8, -0.34, 0.36, 0, 0, 'furn');
    K.bx(B.plastic, -0.2, 0.2, 0, 0.8, -0.34, -0.16, w); K.bx(B.plastic, -0.21, 0.21, 0.78, 0.82, -0.35, -0.15, w);
    K.g(B.plastic, new THREE.CylinderGeometry(0.19, 0.14, 0.4, 16), 0, 0.2, 0.08, 1, 1, 1.25, w);
    K.g(B.plastic, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16), 0, 0.42, 0.08, 1, 1, 1.28, 0xe8e8e4);
    K.bx(B.chrome, 0.08, 0.14, 0.7, 0.72, -0.15, -0.12);
  },
  sink(K, w = 0.7) {
    const B = K.B;
    K.bx(null, -w / 2, w / 2, 0, 0.88, -0.24, 0.24, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0, 0.8, -0.24, 0.22, pick([0xe8e2d6, 0x6a7a6a, 0x8a6a4a]), 0.6);
    K.bx(B.plastic, -w / 2 - 0.02, w / 2 + 0.02, 0.8, 0.86, -0.25, 0.25, 0xf4f4f0); K.bx(B.plastic, -w / 2 + 0.1, w / 2 - 0.1, 0.84, 0.865, -0.12, 0.16, 0xd8e2e6);
    K.g(B.chrome, CYL, 0, 0.95, -0.17, 0.02, 0.18, 0.02); K.bx(B.chrome, -0.015, 0.015, 1.02, 1.04, -0.17, -0.05);
    K.bx(B.chrome, -w / 2 + 0.04, w / 2 - 0.04, 1.15, 1.95, -0.25, -0.235, 0xc8d6de); K.bx(B.paintFlat, -w / 2, w / 2, 1.12, 1.98, -0.255, -0.248, 0xf2efe8);
    K.g(B.glow, BOXG, 0, 2.02, -0.2, w * 0.7, 0.04, 0.05, 0xfff2d8);
  },
  shower(K, s = 0.9) {
    const B = K.B;
    K.bx(B.plastic, -s / 2, s / 2, 0, 0.08, -s / 2, s / 2, 0xf4f4f0); K.bx(B.plastic, -s / 2 + 0.06, s / 2 - 0.06, 0.08, 0.085, -s / 2 + 0.06, s / 2 - 0.06, 0xd8e2e6);
    K.bx(B.glassT, -s / 2, s / 2, 0.08, 2.0, s / 2 - 0.01, s / 2, 0xffffff); K.bx(B.glassT, s / 2 - 0.01, s / 2, 0.08, 2.0, -s / 2, s / 2, 0xffffff);
    K.bx(B.chrome, -s / 2, s / 2, 1.98, 2.02, s / 2 - 0.02, s / 2 + 0.01); K.bx(B.chrome, s / 2 - 0.02, s / 2 + 0.01, 1.98, 2.02, -s / 2, s / 2);
    K.bx(null, -s / 2, s / 2, 0.08, 2.0, s / 2 - 0.03, s / 2, 0, 0, 'block'); K.bx(null, s / 2 - 0.03, s / 2, 0.08, 2.0, -s / 2, s / 2 - 0.5, 0, 0, 'block');
    K.g(B.chrome, CYL, -s / 2 + 0.08, 1.4, -s / 2 + 0.03, 0.015, 1.0, 0.015); K.g(B.chrome, new THREE.CylinderGeometry(0.09, 0.07, 0.03, 14), -s / 2 + 0.22, 1.92, -s / 2 + 0.15, 1, 1, 1, null, undefined, 0.3);
  },
  towels(K) {
    const B = K.B; K.bx(B.chrome, -0.32, 0.32, 1.25, 1.27, 0, 0.06);
    for (const [x0, c] of [[-0.28, pick(FABRIC)], [0.02, pick([0xf2efe8, 0x9ac8d8, 0xe8b8c8])]]) K.bx(B.paintFlat, x0, x0 + 0.26, 0.82, 1.28, 0.03, 0.07, c);
  },
  poster(K, w, h, idx) { const B = K.B; K.bx(B.paintFlat, -w / 2 - 0.03, w / 2 + 0.03, -h / 2 - 0.03, h / 2 + 0.03, 0, 0.006, 0xf6f4ee); K.g(B.art, artGeo(idx, w, h), 0, 0, 0.008); },
  bunk(K, col1 = pick(FABRIC), col2 = pick([0xe8463c, 0x3a8ae8, 0xf2c23a, 0x4ac86a])) {
    const B = K.B, wc = pick([0xe8e2d6, 0x8a6a4a, 0x3a6aa8, 0xd84a4a]), w = 1.0, l = 1.95;
    K.bx(null, -w / 2, w / 2, 0, 1.75, -l / 2, l / 2, 0, 0, 'furn');
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * (w / 2 - 0.04) - 0.04, sx * (w / 2 - 0.04) + 0.04, 0, 1.75, sz * (l / 2 - 0.04) - 0.04, sz * (l / 2 - 0.04) + 0.04, wc, 0.6);
    for (const [y, c] of [[0.18, col1], [1.08, col2]]) {
      K.bx(B.wood, -w / 2, w / 2, y, y + 0.1, -l / 2, l / 2, wc, 0.6);
      K.bx(B.paintFlat, -w / 2 + 0.04, w / 2 - 0.04, y + 0.1, y + 0.26, -l / 2 + 0.04, l / 2 - 0.04, 0xf2efe8);
      K.bx(B.paintFlat, -w / 2 + 0.03, w / 2 - 0.03, y + 0.22, y + 0.3, -l / 2 + 0.5, l / 2 - 0.03, c);
      K.bx(B.paintFlat, -0.3, 0.3, y + 0.26, y + 0.38, -l / 2 + 0.08, -l / 2 + 0.38, 0xf8f6f0);
    }
    K.bx(B.wood, -w / 2, w / 2, 1.38, 1.46, -l / 2, -l / 2 + 0.05, wc, 0.6); K.bx(B.wood, -w / 2, -w / 2 + 0.04, 1.38, 1.46, -l / 2, l / 2 - 0.5, wc, 0.6);
    for (let i = 0; i < 4; i++) K.bx(B.wood, w / 2 - 0.02, w / 2 + 0.03, 0.3 + i * 0.27, 0.34 + i * 0.27, l / 2 - 0.42, l / 2 - 0.06, wc, 0.6);
  },
  toyBox(K) {
    const B = K.B, c = pick([0x3a8ae8, 0xe8463c, 0x4ac86a, 0xf2c23a]);
    K.bx(null, -0.4, 0.4, 0, 0.5, -0.25, 0.25, 0, 0, 'furn');
    K.bx(B.plastic, -0.4, 0.4, 0, 0.42, -0.25, 0.25, c); K.bx(B.plastic, -0.42, 0.42, 0.42, 0.46, -0.27, 0.27, 0xf4f4f0);
    K.g(B.plastic, new THREE.SphereGeometry(0.11, 12, 8), -0.2, 0.55, 0, 1, 1, 1, 0xe8463c); K.bx(B.plastic, 0.05, 0.25, 0.46, 0.66, -0.1, 0.1, 0xf2c23a); K.bx(B.plastic, 0.12, 0.3, 0.66, 0.78, -0.05, 0.11, 0x4ac86a);
  },
  kidDesk(K, w = 1.1) {
    const B = K.B, c = pick([0xf4f4f0, 0x9ac8e8, 0xf2c8d8]);
    K.bx(null, -w / 2, w / 2, 0, 0.66, -0.28, 0.28, 0, 0, 'furn');
    K.bx(B.plastic, -w / 2, w / 2, 0.62, 0.66, -0.28, 0.28, c); for (const sx of [-1, 1]) K.bx(B.plastic, sx * (w / 2 - 0.03) - 0.03, sx * (w / 2 - 0.03) + 0.03, 0, 0.62, -0.26, 0.26, c);
    K.bx(B.paintFlat, -0.32, -0.02, 0.66, 0.67, -0.1, 0.12, 0xf8f6f0); K.bx(B.paintFlat, 0.05, 0.3, 0.66, 0.672, -0.05, 0.14, 0xffe08a);
    for (let i = 0; i < 4; i++) K.g(B.plastic, CYL, 0.38 + i * 0.03, 0.72, -0.15, 0.008, 0.12, 0.008, [0xe8463c, 0x3a8ae8, 0x4ac86a, 0xf2c23a][i]);
    K.g(B.chrome, CYL, -w / 2 + 0.12, 0.85, -0.18, 0.012, 0.38, 0.012, 0x3a8ae8); K.g(B.paintFlat, new THREE.ConeGeometry(0.1, 0.12, 12, 1, true), -w / 2 + 0.2, 1.02, -0.12, 1, 1, 1, 0x3a8ae8, undefined, 0.8); K.g(B.glow, new THREE.SphereGeometry(0.035, 8, 6), -w / 2 + 0.22, 0.98, -0.1, 1, 1, 1, 0xfff0c8);
    K.at(0, 0, 0.5, 2, () => FURN.chair(K, c === 0xf4f4f0 ? 0x3a8ae8 : 0xf4f4f0));
  },
  globe(K) { const B = K.B; K.bx(null, -0.2, 0.2, 0, 1.1, -0.2, 0.2, 0, 0, 'furn'); K.g(B.wood, CYL, 0, 0.35, 0, 0.03, 0.7, 0.03, 0x5a3e2a, 0.6); K.g(B.wood, new THREE.CylinderGeometry(0.2, 0.24, 0.05, 14), 0, 0.03, 0, 1, 1, 1, 0x5a3e2a, 0.6); K.g(B.plastic, new THREE.SphereGeometry(0.22, 16, 12), 0, 0.88, 0, 1, 1, 1, 0x3a7ab8); K.g(B.chrome, new THREE.TorusGeometry(0.25, 0.012, 6, 24), 0, 0.88, 0, 1, 1, 1, 0xb08a3a, undefined, 0, Math.PI / 2, 0.4); },
  filing(K) { const B = K.B; K.bx(null, -0.23, 0.23, 0, 1.05, -0.3, 0.3, 0, 0, 'furn'); K.bx(B.chrome, -0.23, 0.23, 0, 1.05, -0.3, 0.3, 0x6a7078); for (let i = 0; i < 3; i++) { K.bx(B.paintFlat, -0.2, 0.2, 0.08 + i * 0.33, 0.36 + i * 0.33, 0.3, 0.305, 0x5a6068); K.bx(B.chrome, -0.06, 0.06, 0.3 + i * 0.33, 0.32 + i * 0.33, 0.3, 0.33); } },
  ceilLamp(K, warm = 0xffe2a8) { const B = K.B; K.g(B.chrome, CYL, 0, -0.12, 0, 0.012, 0.24, 0.012, 0x2a2b2d); K.g(B.paintFlat, new THREE.CylinderGeometry(0.12, 0.26, 0.18, 16, 1, true), 0, -0.3, 0, 1, 1, 1, 0xf3ead6); K.g(B.glow, new THREE.SphereGeometry(0.08, 10, 8), 0, -0.34, 0, 1, 1, 1, warm); },
  bathtub(K) {
    const B = K.B;
    K.bx(null, -0.85, 0.85, 0, 0.58, -0.4, 0.4, 0, 0, 'furn');
    K.bx(B.plastic, -0.85, 0.85, 0, 0.58, -0.4, 0.4, 0xf2f2ee);
    K.bx(B.plastic, -0.75, 0.75, 0.3, 0.585, -0.3, 0.3, 0xd8e4e8);
    K.g(B.chrome, CYL, -0.78, 0.75, 0, 0.02, 0.35, 0.02);
  },
  art(K, w, h, idx, lit = true) {
    const B = K.B, gold = 0xc9a24a;
    K.bx(B.wood, -w / 2 - 0.1, w / 2 + 0.1, -h / 2 - 0.1, h / 2 + 0.1, 0, 0.035, 0x6a4a22, 0.6);
    K.bx(B.chrome, -w / 2 - 0.12, w / 2 + 0.12, h / 2 + 0.06, h / 2 + 0.12, 0, 0.06, gold); K.bx(B.chrome, -w / 2 - 0.12, w / 2 + 0.12, -h / 2 - 0.12, -h / 2 - 0.06, 0, 0.06, gold);
    K.bx(B.chrome, -w / 2 - 0.12, -w / 2 - 0.06, -h / 2 - 0.06, h / 2 + 0.06, 0, 0.06, gold); K.bx(B.chrome, w / 2 + 0.06, w / 2 + 0.12, -h / 2 - 0.06, h / 2 + 0.06, 0, 0.06, gold);
    K.g(B.art, artGeo(idx, w, h), 0, 0, 0.037);
    if (!lit) return;
    K.bx(B.chrome, -0.02, 0.02, h / 2 + 0.12, h / 2 + 0.3, 0.02, 0.05, 0x8a6a2a); K.bx(B.chrome, -0.02, 0.02, h / 2 + 0.27, h / 2 + 0.31, 0.05, 0.2, 0x8a6a2a);
    K.bx(B.chrome, -w * 0.32, w * 0.32, h / 2 + 0.22, h / 2 + 0.3, 0.17, 0.25, 0x8a6a2a); K.bx(B.glow, -w * 0.3, w * 0.3, h / 2 + 0.215, h / 2 + 0.225, 0.18, 0.24, 0xfff0c8);
  },
  grandChandelier(K) {
    const B = K.B, gold = 0xc9a24a, cry = 0xe8f2ff;
    K.g(B.chrome, CYL, 0, -0.7, 0, 0.025, 1.4, 0.025, gold);
    for (let i = 0; i < 6; i++) K.g(B.chrome, new THREE.TorusGeometry(0.06, 0.014, 5, 10), 0, -0.15 - i * 0.22, 0, 1, 1, 1, gold, undefined, 0, i * 1.57, 0);
    K.g(B.chrome, new THREE.CylinderGeometry(0.3, 0.05, 0.22, 16), 0, -0.02, 0, 1, 1, 1, gold);
    K.g(B.chrome, new THREE.SphereGeometry(0.16, 14, 10), 0, -1.55, 0, 1, 1.3, 1, gold);
    K.g(B.chrome, new THREE.CylinderGeometry(0.06, 0.1, 0.9, 12), 0, -2.05, 0, 1, 1, 1, gold);
    K.g(B.chrome, new THREE.SphereGeometry(0.22, 16, 12), 0, -2.62, 0, 1, 0.8, 1, gold);
    K.g(B.chrome, new THREE.ConeGeometry(0.12, 0.42, 12), 0, -2.95, 0, 1, 1, 1, gold, undefined, Math.PI);
    for (const [yy, r, n] of [[-2.5, 1.1, 12], [-1.95, 0.68, 8]]) {
      K.g(B.chrome, new THREE.TorusGeometry(r, 0.03, 6, 40), 0, yy, 0, 1, 1, 1, gold, undefined, Math.PI / 2);
      K.g(B.chrome, new THREE.TorusGeometry(r * 0.94, 0.014, 5, 40), 0, yy - 0.18, 0, 1, 1, 1, cry, undefined, Math.PI / 2);
      for (let i = 0; i < n; i++) {
        const a = (i + 0.5) / n * Math.PI * 2, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        K.g(B.chrome, CYL, cx / 2, yy - 0.05, cz / 2, 0.018, r, 0.018, gold, undefined, Math.PI / 2, -a + Math.PI / 2, 0);
        K.g(B.chrome, new THREE.CylinderGeometry(0.06, 0.035, 0.07, 10), cx, yy + 0.04, cz, 1, 1, 1, gold);
        K.g(B.paintFlat, new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), cx, yy + 0.15, cz, 1, 1, 1, 0xf6f0e2);
        K.g(B.glow, new THREE.SphereGeometry(0.035, 8, 6), cx, yy + 0.26, cz, 1, 1.7, 1, 0xffe2a0);
        K.g(B.chrome, new THREE.OctahedronGeometry(0.045, 0), cx * 0.97, yy - 0.3, cz * 0.97, 1, 1.9, 1, cry);
        if (i % 2 === 0) K.g(B.chrome, new THREE.OctahedronGeometry(0.035, 0), cx * 0.6, yy - 0.42, cz * 0.6, 1, 2, 1, cry);
      }
    }
  },
  chandelier(K, r = 0.6) {
    const B = K.B;
    K.g(B.chrome, CYL, 0, -0.35, 0, 0.012, 0.7, 0.012);
    K.g(B.chrome, new THREE.TorusGeometry(r, 0.025, 6, 24), 0, -0.72, 0, 1, 1, 1, undefined, undefined, Math.PI / 2);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; K.g(B.paintFlat, new THREE.SphereGeometry(0.06, 8, 6), Math.cos(a) * r, -0.66, Math.sin(a) * r, 1, 1.3, 1, 0xfff4d8); }
  },
};

export const HOUSE_TONES = [0xe9dcc2, 0xd99f7c, 0xbcccd2, 0xe2c27e, 0xc8d1b5, 0xf1ece3, 0xc98f7a, 0xa9b9a0];
/* baño chico: ducha en un rincón, inodoro, lavatorio con espejo, toallero. dx = lado de la puerta (+1 derecha / -1 izquierda) */
function furnishBath(K, x0, x1, z0, z1, F, dx) {
  const xs = dx > 0 ? x0 : x1, q = dx > 0 ? 1 : 3, sgn = dx > 0 ? 1 : -1;
  K.at(xs + sgn * 0.46, F, z0 + 0.46, dx > 0 ? 1 : 0, () => FURN.shower(K, 0.9));
  K.at(xs + sgn * 0.36, F, z0 + 1.55, q, () => FURN.toilet(K));
  K.at((x0 + x1) / 2 + sgn * 0.42, F, z0 + 0.26, 0, () => FURN.sink(K, 0.66));
  K.at(dx > 0 ? x1 - 0.005 : x0 + 0.005, F, z0 + 0.6, dx > 0 ? 3 : 1, () => FURN.towels(K));
  K.at((x0 + x1) / 2, F, (z0 + z1) / 2 + 0.2, 0, () => FURN.rug(K, 0.8, 0.55, pick([0x9ac8d8, 0xf2efe8, 0xe8b8c8])));
  K.bx(K.B.plastic, x0, x1, F + 0.006, F + 0.012, z0, z1, 0xe4e8ea);
}
/* ambientes extra: cuarto de chicos y estudio. Zona libre x0..x1, z0..z1 (pared del fondo en z0), F = piso */
function furnishKids(K, x0, x1, z0, z1, F, doorX) {
  const ww = x1 - x0, dd = z1 - z0;
  K.at(x0 + 0.55, F, z0 + 1.0, 0, () => FURN.bunk(K));
  K.at(x0 + 0.55, F + 1.95, z0 + 0.005, 0, () => FURN.poster(K, 0.55, 0.75, 6));
  if (ww > 2.9) K.at(Math.min(x1 - 0.65, x0 + 1.9), F, z0 + 0.32, 0, () => FURN.kidDesk(K, 1.0));
  if (ww > 2.9) K.at(Math.min(x1 - 0.65, x0 + 1.9), F + 1.55, z0 + 0.005, 0, () => FURN.poster(K, 0.7, 0.5, 7));
  if (dd > 2.8) K.at(x0 + 0.42, F, z1 - 0.32, 2, () => FURN.toyBox(K));
  K.at((x0 + x1) / 2 + 0.2, F, (z0 + z1) / 2 + 0.4, 0, () => FURN.rug(K, Math.min(1.8, ww - 1.3), Math.min(1.3, dd - 1.0), pick([0x4ac8b8, 0xf2c23a, 0xe86a8a, 0x6a8ae8])));
  K.g(K.B.plastic, new THREE.SphereGeometry(0.16, 14, 10), (x0 + x1) / 2 + 0.6, F + 0.16, (z0 + z1) / 2 + 0.7, 1, 1, 1, pick([0xe8463c, 0x3a8ae8, 0xf2f2f2]));
  if (doorX === undefined || Math.abs(doorX - (x1 - 0.5)) > 1.2) K.g(K.B.paintFlat, new THREE.SphereGeometry(0.42, 14, 10), x1 - 0.55, F + 0.28, z1 - 0.7, 1, 0.66, 1, pick([0xe8463c, 0x3a8ae8, 0x4ac86a]));
}
function furnishStudy(K, x0, x1, z0, z1, F) {
  const ww = x1 - x0, dd = z1 - z0;
  K.at(x0 + 0.2, F, z0 + 0.65, 1, () => FURN.bookcase(K, 1.0, 2.1));
  if (dd > 2.9) K.at(x0 + 0.2, F, z0 + 1.75, 1, () => FURN.bookcase(K, 1.0, 2.1));
  if (ww > 2.6) K.at(Math.min(x1 - 0.85, x0 + 1.9), F, z0 + 0.36, 0, () => FURN.desk(K, Math.min(1.5, ww - 1.4)));
  if (ww > 3.6) K.at(x1 - 0.3, F, z0 + 0.36, 0, () => FURN.filing(K));
  if (dd > 2.6) { K.at(x1 - 0.6, F, z1 - 0.6, 2, () => FURN.armchair(K, pick(FABRIC))); K.at(x1 - 0.32, F, z1 - 1.25, 0, () => FURN.lamp(K)); }
  K.at(x0 + 0.62, F, z1 - 0.42, 0, () => FURN.globe(K));
  K.at((x0 + x1) / 2 + 0.25, F, (z0 + z1) / 2 + 0.4, 0, () => FURN.rug(K, Math.min(2.0, ww - 1.3), Math.min(1.4, dd - 1.0), pick([0x6a3a2a, 0x2f4a6a, 0x5a5a4a])));
  K.at(x0 + 0.005, F + 1.6, z1 - 1.0, 1, () => FURN.painting(K, 0.8, 0.6));
}
export function addHouse(B, x, y, z, w, d, h, door, toneHex, opt = {}) {
  const ry = Math.atan2(door.nx, door.nz), W = door.nx ? d : w, D = door.nx ? w : d;
  const K = new Kit(B, x, y, z, ry);
  const two = !!opt.two && D >= 9.2, garage = !!opt.garage && W >= 9.8;
  const tone = new THREE.Color(toneHex), wallB = opt.brick ? B.hbrick : B.plaster, wallTone = opt.brick ? new THREE.Color(1, 1, 1) : tone, wallUV = opt.brick ? 0.83 : 0.5;
  const t = 0.26, F = 0.2, CH = F + 3.5, hh = Math.max(h, two ? CH + 3.7 : CH + 0.5);
  const F1 = CH + 0.2, CH2 = F1 + 3.0, NS = 14, srun = 0.3;
  const ip = new THREE.Color(pick(INT_PAINT)).multiplyScalar(0.74), ext = { b: wallB, c: wallTone, u: wallUV }, int = { b: B.plaster, c: ip, u: 0.5 };
  let ix0 = -W / 2 + t; const ixA = ix0, ix1 = W / 2 - t, iz0 = -D / 2 + t, iz1 = D / 2 - t;
  const gx1 = -W / 2 + 3.7, szb = iz1 - 0.45, szt = szb - NS * srun, sx0 = ix1 - 1.0;
  let RG = null, R2ref = null, upType = '', bathU = null, bathD = null;
  const hasPart = D >= 7.6, pz = iz0 + (iz1 - iz0) * 0.44, kitchen = hasPart && rng() < 0.5;
  /* base, pisos */
  K.bx(B.concrete, -W / 2 - 0.07, W / 2 + 0.07, -2.5, F, -D / 2 - 0.07, D / 2 + 0.07, 0x8d8a84, 0.5, 'floor');
  const fw = pick([0x9a6a44, 0x7a5236, 0xb88a5e, 0x6a4a34]);
  if (hasPart) {
    K.bx(B.wood, ix0, ix1, F - 0.01, F + 0.006, pz, iz1, fw, 0.6);
    K.bx(kitchen ? B.concrete : B.wood, ix0, ix1, F - 0.01, F + 0.006, iz0, pz, kitchen ? pick([0xd9d4ca, 0xc8c0b4, 0xe4e0d8]) : fw, kitchen ? 0.5 : 0.6);
  } else K.bx(B.wood, ix0, ix1, F - 0.01, F + 0.006, iz0, iz1, fw, 0.6);
  /* escalones de la puerta */
  const drop = Math.max(0, F - (opt.doorGround ?? 0));
  const ns = Math.min(5, Math.max(1, Math.ceil(drop / 0.24)));
  for (let i = 0; i < ns; i++) { const top = F - 0.02 - i * (drop / (ns + 0.4)); K.bx(B.concrete, -0.95, 0.95, -2.5, top, D / 2 + i * 0.36, D / 2 + (i + 1) * 0.36 + (i === 0 ? 0.3 : 0), 0x9a968e, 0.5, 'floor'); }
  /* muros con vanos reales */
  const shutter = rng() < 0.5 ? pick([0x2f5a3c, 0x6b4a2a, 0x3a5a7a, 0xe8e2d6]) : null, bars = rng() < 0.4, curtain = rng() < 0.7 ? pick([0xe8dcc8, 0xb8c8d0, 0xd8b8a0, 0xa8b898]) : null;
  const wy0 = F + 0.95, wy1 = F + 2.3;
  const win = (a, ww = 1.15) => ({ a0: a - ww / 2, a1: a + ww / 2, y0: wy0, y1: wy1, t: 'win', shutter, bars, curtain });
  const spread = (L, lo) => { const n = Math.max(1, Math.floor((L - 1.2) / 2.8)), r = []; for (let i = 0; i < n; i++) r.push(lo + L / 2 + ((i + 0.5) / n - 0.5) * (L - 1.6)); return r; };
  const frontA = W > 5.5 ? [-W / 2 + 1.35, W / 2 - 1.35] : [];
  const backA = spread(W, -W / 2);
  const segs = hasPart ? [[iz0, pz - 0.07], [pz + 0.07, iz1]] : [[iz0, iz1]];
  const sideA = []; for (const [s0, s1] of segs) { const L = s1 - s0; if (L > 2.2) { const n = L > 5.8 ? 2 : 1; for (let i = 0; i < n; i++) sideA.push(s0 + (i + 0.5) * L / n); } }
  const deco = { trim: 0xf0ede6 };
  const frontW = frontA.filter((a) => !garage || a > gx1 + 0.4);
  K.wall('x', D / 2 - t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: 1 }, [{ a0: -0.6, a1: 0.6, y0: F, y1: F + 2.3, t: 'door', leaf: pick([0x7a4a2a, 0x2f5a3c, 0x3a4f6e, 0x6b2f2a]) }, ...frontW.map((a) => win(a)), ...(garage ? [{ a0: -W / 2 + 0.5, a1: gx1 - 0.45, y0: F, y1: F + 2.35, t: 'gap' }] : [])], deco);
  K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: -1 }, backA.map((a) => win(a)), deco);
  K.wall('z', -W / 2 + t / 2, -D / 2 + t, D / 2 - t, -0.4, CH, t, { ext, int, side: -1 }, sideA.map((a) => win(a)), deco);
  K.wall('z', W / 2 - t / 2, -D / 2 + t, D / 2 - t, -0.4, CH, t, { ext, int, side: 1 }, sideA.map((a) => win(a)), deco);
  /* garage a un costado: persiana levantada, entrada de autos y un auto adentro */
  if (garage) {
    const g0 = ixA, g1 = gx1 - 0.07, ga0 = -W / 2 + 0.5, ga1 = gx1 - 0.45;
    K.wall('z', gx1, iz0, iz1, F, CH, 0.14, { both: int }, [], deco);
    K.bx(B.concrete, g0, g1, F - 0.005, F + 0.012, iz0, iz1, 0x8f8c86, 0.5);
    K.bx(B.chrome, ga0, ga1, F + 2.0, F + 2.35, D / 2 - t - 0.02, D / 2 - t + 0.06, 0xc8ccd0);
    for (let yy = F + 2.04; yy < F + 2.34; yy += 0.075) K.bx(B.paintFlat, ga0, ga1, yy, yy + 0.012, D / 2 - t + 0.06, D / 2 - t + 0.07, 0x8a9096);
    K.bx(B.concrete, ga0 - 0.2, ga1 + 0.2, -2.5, F - 0.02, D / 2, D / 2 + 0.6, 0x9a968e, 0.5, 'floor');
    K.bx(B.concrete, ga0 - 0.2, ga1 + 0.2, -0.6, 0.05, D / 2 + 0.6, D / 2 + 3.6, 0xb4afa6, 0.5);
    const gcx = (g0 + g1) / 2, gcz = (iz0 + iz1) / 2 + 0.4;
    if (rng() < 0.75) { const wp = K.w(gcx, F, gcz); addCar(B, wp.x, wp.y, wp.z, ry + Math.PI / 2 + (rng() < 0.5 ? Math.PI : 0), pick([0x8c1c1c, 0x1d3f73, 0xd8d8d2, 0x2b2d30, 0x6b6f73, 0x2f5a3a])); K.bx(null, gcx - 0.95, gcx + 0.95, F, F + 1.45, gcz - 2.25, gcz + 2.25, 0, 0, 'furn'); }
    K.at(gcx, F, iz0 + 0.3, 0, () => FURN.bookcase(K, Math.min(2.2, g1 - g0 - 0.4), 1.8));
    RG = K.room(g0, g1, iz0, iz1, F, [K.w((ga0 + ga1) / 2, F, D / 2 + 1.9), K.w((ga0 + ga1) / 2, F, iz1 - 1.0)], 'garage'); RG.lane = false;
    ix0 = gx1 + 0.07;
  }
  /* zócalo exterior y farol de la puerta */
  K.bx(B.chrome, -0.12, 0.12, F + 2.55, F + 2.8, D / 2, D / 2 + 0.12);
  K.bx(B.paintFlat, -0.08, 0.08, F + 2.45, F + 2.56, D / 2 + 0.02, D / 2 + 0.1, 0xfff1c8);
  if (B.winGlow) { K.bx(B.winGlow, -0.085, 0.085, F + 2.445, F + 2.565, D / 2 + 0.015, D / 2 + 0.105, 0xffd9a0); K.g(B.lpool, new THREE.PlaneGeometry(4.2, 4.2), 0, F + 0.04, D / 2 + 1.2, 1, 1, 1, 0xffc890, undefined, -Math.PI / 2); }
  /* alero sobre la puerta con dos postes, macetas con flores y detalles de fachada */
  const awn = pick([0xe8e4dc, 0x6b4a32, 0x3a3d42]);
  K.bx(awn === 0x6b4a32 ? B.wood : B.concrete, -1.2, 1.2, F + 2.92, F + 3.06, D / 2, D / 2 + 1.15, awn, 0.5);
  K.bx(B.paintFlat, -1.22, 1.22, F + 2.88, F + 2.92, D / 2 + 1.1, D / 2 + 1.17, 0xf4f1ea);
  if (rng() < 0.6) for (const sx of [-1, 1]) K.bx(B.wood, sx * 1.08 - 0.06, sx * 1.08 + 0.06, -0.1, F + 2.9, D / 2 + 1.0, D / 2 + 1.12, 0xf0ede6, 0.6);
  const FLOWERS = [0xe8463c, 0xf2c230, 0xff8ac8, 0xffffff, 0xb070e0, 0xff7a2a];
  for (const a of frontW) {
    K.bx(B.wood, a - 0.62, a + 0.62, wy0 - 0.3, wy0 - 0.06, D / 2 + 0.02, D / 2 + 0.3, pick([0x9a4a2a, 0x5a3a24, 0x3a5a3a]), 0.6);
    const fc = pick(FLOWERS);
    for (let q = 0; q < 7; q++) K.bx(B.paintFlat, a - 0.54 + q * 0.18 - 0.05, a - 0.54 + q * 0.18 + 0.05, wy0 - 0.06, wy0 + 0.05 + (q % 2) * 0.05, D / 2 + 0.1, D / 2 + 0.22, q % 3 === 1 ? 0x3f7a32 : fc);
  }
  for (const sx of [-1, 1]) K.bx(B.chrome, sx * (W / 2 + 0.02) - 0.05, sx * (W / 2 + 0.02) + 0.05, -0.1, hh, D / 2 - 0.05, D / 2 + 0.07, 0x8a9096);
  if (rng() < 0.55) { const sd = rng() < 0.5 ? 1 : -1; K.bx(B.plastic, sd * W / 2 - (sd > 0 ? 0 : 0.42), sd * W / 2 + (sd > 0 ? 0.42 : 0), F + 0.25, F + 0.95, -0.55, 0.55, 0xdedcd6); K.bx(B.paintFlat, sd * (W / 2 + (sd > 0 ? 0.425 : -0.425)) - 0.01, sd * (W / 2 + (sd > 0 ? 0.425 : -0.425)) + 0.01, F + 0.35, F + 0.85, -0.4, 0.4, 0x3a3d42); }
  if (rng() < 0.7) { K.bx(B.wood, 1.55, 1.65, -0.4, 1.05, D / 2 + 2.3, D / 2 + 2.4, 0x5a4030, 0.6); K.bx(B.carPaint, 1.42, 1.78, 1.05, 1.35, D / 2 + 2.15, D / 2 + 2.6, pick([0x2f4a7a, 0x8a2a2a, 0x2f5a3a, 0x2a2d31])); }
  /* cielorraso + franja superior (sólida) */
  if (two) {
    /* planta alta: losa con hueco, escalera de 14 escalones y muros con ventanas reales */
    K.bx(B.plaster, ixA, sx0 - 0.05, CH - 0.04, CH, iz0, iz1, 0xb8b4ac, 0.5); K.bx(B.plaster, sx0 - 0.05, ix1, CH - 0.04, CH, iz0, szt, 0xb8b4ac, 0.5);
    K.bx(B.concrete, ixA, sx0 - 0.05, CH, F1, iz0, iz1, 0x8d8a84, 0.5, 'floor'); K.bx(B.concrete, sx0 - 0.05, ix1, CH, F1, iz0, szt, 0x8d8a84, 0.5, 'floor');
    K.bx(B.wood, ixA, sx0 - 0.05, F1 - 0.01, F1 + 0.006, iz0, iz1, fw, 0.6); K.bx(B.wood, sx0 - 0.05, ix1, F1 - 0.01, F1 + 0.006, iz0, szt, fw, 0.6);
    const rise = (F1 - F) / NS;
    for (let i = 0; i < NS; i++) { const za = szb - (i + 1) * srun, zb = szb - i * srun, tp = F + (i + 1) * rise; K.bx(B.concrete, sx0, ix1, F, tp - 0.04, za, zb, 0xd8d4cc, 0.5, 'floor'); K.bx(B.wood, sx0, ix1, tp - 0.04, tp, za - 0.02, zb, 0x6b4a32, 0.6); }
    K.bx(null, sx0 - 0.12, sx0 - 0.04, F1, F1 + 1.0, szt + 0.6, iz1, 0, 0, 'block');
    for (let zz = szt + 0.6; zz < iz1; zz += 0.42) K.bx(B.wood, sx0 - 0.1, sx0 - 0.06, F1, F1 + 0.95, zz - 0.025, zz + 0.025, 0xf0ede6, 0.6);
    K.bx(B.wood, sx0 - 0.13, sx0 - 0.03, F1 + 0.92, F1 + 1.0, szt + 0.6, iz1, 0x6b4a32, 0.6);
    for (let i = 3; i < NS; i += 2) { const zz = szb - i * srun, tp = F + i * rise; K.bx(B.wood, sx0 + 0.02, sx0 + 0.06, tp, tp + 0.95, zz - 0.025, zz + 0.025, 0xf0ede6, 0.6); }
    const wu0 = F1 + 0.9, wu1 = F1 + 2.2, winU = (a, ww = 1.15) => ({ a0: a - ww / 2, a1: a + ww / 2, y0: wu0, y1: wu1, t: 'win', shutter, bars: false, curtain });
    const upFront = W > 7.5 ? [-W / 2 + 1.35, 0, W / 2 - 1.35] : [0], upSide = spread(iz1 - iz0, iz0);
    K.wall('x', D / 2 - t / 2, -W / 2, W / 2, CH, CH2, t, { ext, int, side: 1 }, upFront.map((a) => winU(a)), deco);
    K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, CH, CH2, t, { ext, int, side: -1 }, backA.map((a) => winU(a)), deco);
    K.wall('z', -W / 2 + t / 2, -D / 2 + t, D / 2 - t, CH, CH2, t, { ext, int, side: -1 }, upSide.map((a) => winU(a)), deco);
    K.wall('z', W / 2 - t / 2, -D / 2 + t, D / 2 - t, CH, CH2, t, { ext, int, side: 1 }, upSide.map((a) => winU(a)), deco);
    K.bx(B.concrete, -W / 2 - 0.07, W / 2 + 0.07, CH + 0.02, CH + 0.2, -D / 2 - 0.07, D / 2 + 0.07, 0xe2ddd2, 0.5);
    for (const a of upFront) { K.bx(B.concrete, a - 0.7, a + 0.7, wu0 - 0.14, wu0, D / 2, D / 2 + 0.16, 0xe8e4dc, 0.5); }
    K.bx(B.plaster, ixA, ix1, CH2 - 0.04, CH2, iz0, iz1, 0xb8b4ac, 0.5);
    K.bx(wallB, -W / 2, W / 2, CH2, hh, -D / 2, D / 2, wallTone, wallUV);
    const fwU = fw, bw = 2.2, bd2 = 2.2, fz = iz0 + bd2 + 0.2, xr = sx0 - 0.25;
    upType = rng() < 0.4 ? 'dormitorio' : rng() < 0.55 ? 'chicos' : 'estudio';
    bathU = { x0: ixA, x1: ixA + bw, z0: iz0, z1: iz0 + bd2, F: F1, name: 'baño' };
    K.wall('x', iz0 + bd2 + 0.06, ixA, ixA + bw + 0.12, F1, CH2 - 0.04, 0.12, { both: int }, [], deco);
    K.wall('z', ixA + bw + 0.06, iz0, iz0 + bd2, F1, CH2 - 0.04, 0.12, { both: int }, [{ a0: iz0 + 1.25, a1: iz0 + 2.05, y0: F1, y1: F1 + 2.1, t: 'door', leaf: 0xf0ede6 }], deco);
    furnishBath(K, ixA, ixA + bw, iz0, iz0 + bd2, F1, 1);
    K.at(ixA + bw / 2, CH2 - 0.04, iz0 + bd2 / 2, 0, () => FURN.ceilLamp(K, 0xfff2e0));
    K.at((ixA + xr) / 2, CH2 - 0.04, (fz + iz1) / 2, 0, () => FURN.ceilLamp(K));
    const bx0 = ixA + bw + 0.3, bx1 = xr - 1.4;
    if (upType === 'dormitorio') {
      K.at(ixA + 1.25, F1, iz1 - 1.05, 2, () => FURN.bed(K, 1.4, 1.95));
      K.at(ixA + 2.2, F1, iz1 - 0.24, 2, () => FURN.nightstand(K));
      K.at(ixA + 0.31, F1, fz + 0.75, 1, () => FURN.wardrobe(K, 1.3));
      K.at((ixA + xr) / 2 + 0.3, F1, (fz + iz1) / 2 - 0.3, 0, () => FURN.rug(K, 2.0, 1.5, fwU === 0x6a4a34 ? 0x8a3a3a : undefined));
      if (bx1 - bx0 > 1.1) K.at((bx0 + bx1) / 2, F1, iz0 + 0.2, 0, () => FURN.bookcase(K, Math.min(1.2, bx1 - bx0), 2.0));
      K.at(ixA + 0.005, F1 + 1.6, iz1 - 2.6, 1, () => FURN.painting(K, 1.0, 0.7));
      K.at(xr - 0.3, F1, iz1 - 0.35, 0, () => FURN.plant(K));
    } else if (upType === 'chicos') {
      furnishKids(K, ixA, xr, fz, iz1, F1, xr);
      if (bx1 - bx0 > 1.1) K.at((bx0 + bx1) / 2, F1, iz0 + 0.32, 0, () => FURN.kidDesk(K, Math.min(1.1, bx1 - bx0)));
    } else {
      furnishStudy(K, ixA, xr, fz, iz1, F1);
      if (bx1 - bx0 > 1.1) K.at((bx0 + bx1) / 2, F1, iz0 + 0.2, 0, () => FURN.bookcase(K, Math.min(1.2, bx1 - bx0), 2.0));
    }
  } else {
  K.bx(B.plaster, ixA, ix1, CH - 0.04, CH, iz0, iz1, 0xb8b4ac, 0.5);
  K.bx(B.paintFlat, ixA, ix1, CH - 0.1, CH - 0.04, iz1 - 0.06, iz1, 0xf4f1ea); K.bx(B.paintFlat, ixA, ix1, CH - 0.1, CH - 0.04, iz0, iz0 + 0.06, 0xf4f1ea);
  K.bx(wallB, -W / 2, W / 2, CH, hh, -D / 2, D / 2, wallTone, wallUV);
  }
  if (!two && hh - CH > 1.9) {
    const yy = CH + (hh - CH) * 0.52, wh = Math.min(1.3, hh - CH - 0.6);
    for (const a of [0, ...frontA]) K.fakeWin('x', D / 2, 1, a, yy, 1.12, wh, deco.trim, shutter);
    for (const a of backA) K.fakeWin('x', -D / 2, -1, a, yy, 1.12, wh, deco.trim, shutter);
    for (const a of sideA) { K.fakeWin('z', -W / 2, -1, a, yy, 1.12, wh, deco.trim, shutter); K.fakeWin('z', W / 2, 1, a, yy, 1.12, wh, deco.trim, shutter); }
  }
  if (opt.walk) {
    const ww = 1.5;
    for (const [px, pz2, sx, sz] of [[0, D / 2 + ww / 2, W + ww * 2, ww], [0, -D / 2 - ww / 2, W + ww * 2, ww], [W / 2 + ww / 2, 0, ww, D], [-W / 2 - ww / 2, 0, ww, D]]) K.bx(B.concrete, px - sx / 2, px + sx / 2, -0.6, 0.05, pz2 - sz / 2, pz2 + sz / 2, 0xb4afa6, 0.5);
  }
  /* techo */
  let top = hh + 0.27;
  if (opt.pitched) {
    const alongX = W >= D, span = alongX ? D : W, len = alongX ? W : D, rh = span * (0.28 + rng() * 0.08), ov = 0.45;
    const tri = (sp, h2) => { const sh = new THREE.Shape(); sh.moveTo(-sp / 2, 0); sh.lineTo(sp / 2, 0); sh.lineTo(0, h2); sh.closePath(); return sh; };
    const roof = new THREE.ExtrudeGeometry(tri(span + ov * 2, rh + ov * rh / (span / 2)), { depth: len + ov * 2, bevelEnabled: false });
    roof.translate(0, -ov * rh / (span / 2), -(len + ov * 2) / 2);
    { const ruv = roof.attributes.uv, rp = roof.attributes.position; for (let i = 0; i < rp.count; i++) ruv.setXY(i, rp.getZ(i) * 0.42, Math.abs(rp.getX(i)) * 0.5 + rp.getY(i) * 0.2); }
    const gable = new THREE.ExtrudeGeometry(tri(span, rh), { depth: len - 0.02, bevelEnabled: false }); gable.translate(0, 0, -(len - 0.02) / 2);
    const rr = alongX ? Math.PI / 2 : 0;
    K.g(B.tiles, roof, 0, hh + 0.05, 0, 1, 1, 1, new THREE.Color().setRGB(0.85 + rng() * 0.2, 0.85 + rng() * 0.15, 0.85 + rng() * 0.15), 0, 0, rr);
    K.g(wallB, gable, 0, hh, 0, 1, 1, 1, wallTone, wallUV, 0, rr);
    K.bx(B.concrete, -W / 2 - 0.09, W / 2 + 0.09, hh - 0.14, hh + 0.04, -D / 2 - 0.09, D / 2 + 0.09, 0xd9d5cc, 0.5);
    const cx = (rng() - 0.5) * (W - 2), cz = (rng() - 0.5) * (D - 2);
    K.bx(B.hbrick, cx - 0.28, cx + 0.28, hh, hh + rh + 0.45, cz - 0.28, cz + 0.28, 0xffffff, 0.83);
    K.bx(B.concrete, cx - 0.35, cx + 0.35, hh + rh + 0.45, hh + rh + 0.55, cz - 0.35, cz + 0.35, 0x8d8a84, 0.5);
    top = hh + rh * 0.55;
  } else {
    K.bx(B.concrete, -W / 2 - 0.13, W / 2 + 0.13, hh - 0.15, hh + 0.05, -D / 2 - 0.13, D / 2 + 0.13, 0xd9d5cc, 0.5);
    K.bx(B.concrete, -W / 2 + 0.03, W / 2 - 0.03, hh + 0.01, hh + 0.27, -D / 2 + 0.03, D / 2 - 0.03, 0x5f5a54, 0.5);
    for (const [x0, x1, z0, z1] of [[-W / 2, W / 2, D / 2 - 0.18, D / 2], [-W / 2, W / 2, -D / 2, -D / 2 + 0.18], [W / 2 - 0.18, W / 2, -D / 2, D / 2], [-W / 2, -W / 2 + 0.18, -D / 2, D / 2]]) K.bx(wallB, x0, x1, hh + 0.27, hh + 0.92, z0, z1, wallTone, wallUV);
    if (rng() < 0.65) {
      const tx = (rng() - 0.5) * (W - 2.4), tz = (rng() - 0.5) * (D - 2.4);
      K.bx(B.concrete, tx - 0.55, tx + 0.55, hh + 0.27, hh + 0.8, tz - 0.55, tz + 0.55, 0x9b9790, 0.5);
      K.g(B.plastic, new THREE.CylinderGeometry(0.55, 0.55, 1.15, 18), tx, hh + 1.38, tz, 1, 1, 1, rng() < 0.5 ? 0x1d1f22 : 0x3f78b0);
    }
  }
  K.bx(null, -W / 2, W / 2, two ? CH2 : CH, top, -D / 2, D / 2, 0, 0, 'ceil');
  /* paredes internas */
  if (hasPart) K.wall('x', pz, ix0, ix1, F, CH, 0.14, { both: int }, [{ a0: -0.55, a1: 0.55, y0: F, y1: F + 2.2, t: 'door', leaf: 0xe8e2d6 }], deco);
  /* recorrido para la IA: afuera → umbral → adentro */
  const dOut = K.w(0, F, D / 2 + 1.9), dIn = K.w(0, F, iz1 - 1.0);
  const fz0 = hasPart ? pz + 0.07 : iz0;
  const R1 = K.room(ix0, ix1, fz0, iz1, F, [dOut, dIn], 'living');
  let R3 = null;
  if (two) {
    const stR = K.wb(sx0, ix1, F - 0.5, F1 - 0.1, szt, szb + 0.3); stR.path = [dOut, dIn, K.w(ix1 - 0.5, F, szb + 0.2)]; stR.name = 'escalera'; K.regions.push(stR);
    const upR = K.wb(ixA, ix1, F1 - 0.4, F1 + 2.9, iz0, iz1); upR.path = [...stR.path, K.w(ix1 - 0.5, F1, szt - 0.6)]; upR.name = 'planta alta'; K.regions.push(upR);
    R3 = { x0: ixA, x1: sx0 - 0.2, z0: iz0 + 2.45, z1: iz1, F: F1, name: upType === 'chicos' ? 'cuarto de chicos' : upType === 'estudio' ? 'estudio' : 'planta alta' }; K.rooms.push(R3);
    if (bathU) { K.rooms.push(bathU); const bR = K.wb(bathU.x0, bathU.x1, F1 - 0.4, F1 + 2.9, bathU.z0, bathU.z1); bR.path = [...upR.path, K.w(ixA + 2.9, F1, iz0 + 1.65), K.w(ixA + 1.5, F1, iz0 + 1.65)]; bR.name = 'baño'; K.regions.push(bR); }
    R1.x1 = sx0 - 0.15;
  }
  /* living: sillón contra la pared izquierda, mesa ratona, alfombra, tele si entra */
  const zc = (fz0 + iz1) / 2 - 0.15, dR = iz1 - fz0, sw = dR > 3.4 ? 2.1 : 1.6;
  if (-0.9 - ix0 - 0.3 > 0.9) K.at((ix0 - 0.9) / 2, F, zc, 1, () => FURN.rug(K, Math.min(2.6, dR - 0.8), Math.min(2.2, -0.9 - ix0 - 0.3)));
  K.at(ix0 + 0.47, F, zc, 1, () => FURN.sofa(K, sw));
  K.at(ix0 + 1.55, F, zc, 1, () => FURN.coffeeTable(K, 1.0, 0.55));
  if (-1.0 - (ix0 + 1.9) > 0.5) K.at(-1.0 - 0.24, F, zc, 3, () => FURN.tv(K, 1.4));
  if (zc + sw / 2 + 0.5 < iz1 - 0.25) K.at(ix0 + 0.28, F, Math.min(iz1 - 0.3, zc + sw / 2 + 0.35), 0, () => FURN.lamp(K));
  else if (zc - sw / 2 - 0.5 > fz0 + 0.3) K.at(ix0 + 0.28, F, zc - sw / 2 - 0.35, 0, () => FURN.plant(K));
  K.at(ix0 + 0.005, F + 1.65, zc, 1, () => FURN.painting(K, Math.min(1.3, sw * 0.6), 0.75));
  K.at((ix0 + ix1) / 2, CH - 0.04, zc, 0, () => FURN.ceilLamp(K));
  /* lado derecho: comedor o biblioteca */
  const rx = (0.95 + ix1) / 2, rw = ix1 - 0.95;
  if (!two && dR > 2.6 && rw > 1.9) K.at(rx, F, zc, 0, () => FURN.table(K, Math.min(1.5, rw - 0.5), 0.8, rw > 2.4 ? 4 : 2));
  if (!two && iz1 - 0.2 - (zc + 1.0) > 0.4 && rng() < 0.7) K.at(rx, F, iz1 - 0.25, 2, () => FURN.sideboard(K, Math.min(1.4, rw - 0.4)));
  if (!hasPart) {
    /* casa chica: cocina contra el fondo */
    K.at(rx, F, iz0 + 0.31, 0, () => FURN.counter(K, Math.min(2.4, rw - 0.85)));
    if (!backA.some((a) => a > ix1 - 0.95 - 0.6)) K.at(ix1 - 0.37, F, iz0 + 0.36, 0, () => FURN.fridge(K));
  }
  if (hasPart) {
    const btype = kitchen ? 'cocina' : two || rng() < 0.4 ? 'dormitorio' : rng() < 0.5 ? 'chicos' : 'estudio';
    const R2 = K.room(ix0, ix1, iz0, pz - 0.07, F, [dOut, dIn, K.w(0, F, pz + 0.9), K.w(0, F, pz - 0.85)], { cocina: 'cocina', dormitorio: 'dormitorio', chicos: 'cuarto de chicos', estudio: 'estudio' }[btype]); R2ref = R2; const R2reg = K.regions[K.regions.length - 1];
    const bz0 = iz0, bz1 = pz - 0.07, dB = bz1 - bz0, enSuite = btype !== 'cocina' && btype !== 'estudio' && !two && ix1 - ix0 >= 5.2 && dB >= 3.1;
    K.at((ix0 + (enSuite ? ix1 - 2.1 : ix1)) / 2, CH - 0.04, (bz0 + bz1) / 2, 0, () => FURN.ceilLamp(K));
    if (enSuite) {
      const xb = ix1 - 2.0; bathD = { x0: xb, x1: ix1, z0: bz0, z1: bz0 + 2.0, F, name: 'baño' };
      K.wall('x', bz0 + 2.06, xb - 0.12, ix1, F, CH - 0.04, 0.12, { both: int }, [], deco);
      K.wall('z', xb - 0.06, bz0, bz0 + 2.0, F, CH - 0.04, 0.12, { both: int }, [{ a0: bz0 + 1.1, a1: bz0 + 1.9, y0: F, y1: F + 2.1, t: 'door', leaf: 0xf0ede6 }], deco);
      furnishBath(K, xb, ix1, bz0, bz0 + 2.0, F, -1);
      K.at(xb + 1.0, CH - 0.04, bz0 + 1.0, 0, () => FURN.ceilLamp(K, 0xfff2e0));
      K.rooms.push(bathD); const bR = K.wb(xb, ix1, F - 0.4, F + 2.9, bz0, bz0 + 2.0); bR.path = [...R2reg.path, K.w(xb - 0.7, F, bz0 + 1.5), K.w(xb + 1.0, F, bz0 + 1.5)]; bR.name = 'baño'; K.regions.push(bR);
    }
    if (kitchen) {
      K.at(rx, F, bz0 + 0.31, 0, () => FURN.counter(K, Math.min(2.6, rw - 0.85), { upper: !backA.some((a) => Math.abs(a - rx) < rw / 2 + 0.6) }));
      if (!backA.some((a) => a > ix1 - 0.95 - 0.6)) K.at(ix1 - 0.37, F, bz0 + 0.36, 0, () => FURN.fridge(K));
      if (dB > 2.6) K.at((ix0 - 0.95) / 2, F, (bz0 + bz1) / 2, 1, () => FURN.table(K, 1.0, 0.7, 2));
    } else if (btype === 'chicos') {
      furnishKids(K, ix0, enSuite ? ix1 - 2.15 : ix1, bz0, bz1, F, 0);
    } else if (btype === 'estudio') {
      furnishStudy(K, ix0, ix1, bz0, bz1, F);
    } else {
      const bx = ix0 + 0.55 + 0.7; K.at(bx, F, bz0 + 1.0, 0, () => FURN.bed(K, 1.4, 1.95));
      K.at(bx - 0.7 - 0.3, F, bz0 + 0.24, 0, () => FURN.nightstand(K));
      if (rw > 1.4 && !enSuite) K.at(rx, F, bz1 - 0.31, 2, () => FURN.wardrobe(K, Math.min(1.3, rw - 0.4)));
      else if (enSuite && bx + 1.9 < ix1 - 2.2) K.at(bx + 1.35, F, bz0 + 0.24, 0, () => FURN.nightstand(K));
      K.at(bx, F + 1.75, bz0 + 0.005, 0, () => FURN.painting(K, 0.9, 0.6));
    }
    if (dB > 3.0 && (btype === 'cocina' || btype === 'dormitorio')) K.at((ix0 - 0.95) / 2 + 0.2, F, (bz0 + bz1) / 2 + 0.6, 0, () => FURN.rug(K, 1.6, 1.1));
    R2.lane = true;
  }
  const spotsC = K.spots(R1, 2), spotsB = R2ref ? K.spots(R2ref, 2) : [], spotsU = R3 ? K.spots(R3, 2) : [], spotsG = RG ? K.spots(RG, 2) : [], spotsW = [bathU, bathD].filter(Boolean).flatMap((r) => K.spots(r, 1));
  return { top, two, garage, solids: K.solids, regions: K.regions, spots: [...spotsC, ...spotsB, ...spotsU, ...spotsG, ...spotsW], floorY: F, foot: K.wb(-W / 2 - 0.1, W / 2 + 0.1, 0, 1, -D / 2 - 0.1, D / 2 + 0.1) };
}

/* ---------- la mansión del centro ---------- */
export function addMansion(B, x, y, z, ry = 0, opt = {}) {
  const K = new Kit(B, x, y, z, ry);
  const baseY = opt.basement ? -0.55 : -3;
  const W = 28, D = 20, t = 0.36, F0 = 0.6, F1 = F0 + 4.3, SL = 0.35, RT = F1 + 4.0, ix = W / 2 - t, iz = D / 2 - t;
  const ext = { b: B.plaster, c: 0xf3e9d6, u: 0.5 }, deco = { trim: 0xf6f2ea };
  const paint = { hall: 0xf2ece0, lib: 0x5a4a3a, liv: 0xe6dccb, din: 0xd9e1d4, kit: 0xf1ede6, bed: 0xdfe5ea, game: 0x3a4a5a, suite: 0xe9dcd6, study: 0xd8cfc0 };
  const sk = (c) => ({ b: B.plaster, c: new THREE.Color(c).multiplyScalar(0.78), u: 0.5 });
  /* base, porche y escalinata */
  K.bx(B.concrete, -W / 2 - 0.15, W / 2 + 0.15, baseY, F0, -D / 2 - 0.15, D / 2 + 0.15, 0xb8b2a6, 0.5, 'floor');
  K.bx(B.concrete, -4.4, 4.4, -3, F0, D / 2, D / 2 + 3.4, 0xd8d2c6, 0.5, 'floor');
  K.bx(B.concrete, -4.4, 4.4, -3, F0 - 0.2, D / 2 + 3.4, D / 2 + 3.85, 0xcfc9bd, 0.5, 'floor');
  K.bx(B.concrete, -4.4, 4.4, -3, F0 - 0.4, D / 2 + 3.85, D / 2 + 4.3, 0xc6c0b4, 0.5, 'floor');
  /* pisos */
  const parquet = 0x8a5a36;
  K.bx(B.concrete, -4.4, 4.4, F0 - 0.01, F0 + 0.006, -iz, iz, 0xeeeae2, 0.5);
  K.bx(B.wood, -ix, -4.6, F0 - 0.01, F0 + 0.006, -iz, iz, parquet, 0.6);
  K.bx(B.concrete, 4.6, ix, F0 - 0.01, F0 + 0.006, -iz, 0, 0xe4e0d8, 0.5);
  K.bx(B.wood, 4.6, ix, F0 - 0.01, F0 + 0.006, 0, iz, 0x6a4430, 0.6);
  /* losa del primer piso: doble altura sobre la escalera imperial y galería alrededor del vacío */
  const gx = 2.4, gz0 = -3.0, gz1 = 1.2, Fm = F0 + (F1 - F0) / 2;
  for (const [x0, x1, z0, z1] of [[-ix, -4.4, -iz, iz], [4.4, ix, -iz, iz], [-4.4, -gx, gz0, iz], [gx, 4.4, gz0, iz], [-gx, gx, gz1, iz]]) {
    K.bx(B.concrete, x0, x1, F1 - SL, F1, z0, z1, 0xe9e5dc, 0.5, 'floor');
    K.bx(B.wood, x0, x1, F1, F1 + 0.006, z0, z1, 0x7a5032, 0.6);
    K.bx(B.plaster, x0, x1, F1 - SL - 0.01, F1 - SL, z0, z1, 0xbcb8b0, 0.5);
  }
  /* escalera imperial: tramo central hasta el descanso y dos tramos laterales que vuelven hacia el frente */
  const NC = 8, rr = (Fm - F0) / NC, rn = 0.42, zc0 = gz0, zL = zc0 - NC * rn, zB = zL - 2.04, RUN = 0x7a2e2a;
  for (let i = 0; i < NC; i++) {
    const za = zc0 - (i + 1) * rn, zb = zc0 - i * rn, top = F0 + (i + 1) * rr;
    K.bx(B.concrete, -1.6, 1.6, F0, top - 0.04, za, zb, 0xf0ece4, 0.5, 'floor');
    K.bx(B.wood, -1.6, 1.6, top - 0.04, top, za - 0.02, zb, 0x5a3a24, 0.6);
    K.bx(B.wood, -1.1, 1.1, top, top + 0.012, za, zb - 0.05, RUN, 0.6);
  }
  K.bx(B.concrete, -4.4, 4.4, Fm - 0.24, Fm - 0.04, zB, zL, 0xf0ece4, 0.5, 'floor');
  K.bx(B.wood, -4.4, 4.4, Fm - 0.04, Fm, zB, zL, 0x5a3a24, 0.6);
  K.bx(B.wood, -3.8, 3.8, Fm, Fm + 0.012, zB + 0.25, zL - 0.05, RUN, 0.6);
  K.bx(B.plaster, -4.4, 4.4, Fm - 0.25, Fm - 0.24, zB, zL, 0xd8d2c6, 0.5);
  for (const sx of [-1, 1]) for (const zz of [zB + 0.25, zL - 0.25]) {
    K.g(B.concrete, new THREE.CylinderGeometry(0.16, 0.19, Fm - 0.24 - F0, 16), sx * 2.6, (F0 + Fm - 0.24) / 2, zz, 1, 1, 1, 0xf4efe4, 0.5);
    K.bx(null, sx * 2.6 - 0.18, sx * 2.6 + 0.18, F0, Fm - 0.24, zz - 0.18, zz + 0.18, 0, 0, 'block');
  }
  const ang = Math.atan2(rr, rn), slen = Math.hypot(NC * rn, Fm - F0);
  for (const sx of [-1, 1]) {
    const xa = Math.min(sx * 2.6, sx * 4.4), xb = Math.max(sx * 2.6, sx * 4.4);
    for (let i = 0; i < NC; i++) {
      const za = zL + i * rn, zb = zL + (i + 1) * rn, top = Fm + (i + 1) * rr;
      K.bx(B.concrete, xa, xb, top - 0.26, top - 0.04, za, zb + 0.02, 0xf0ece4, 0.5, 'floor');
      K.bx(B.wood, xa, xb, top - 0.04, top, za, zb + 0.02, 0x5a3a24, 0.6);
      K.bx(B.wood, xa + 0.3, xb - 0.3, top, top + 0.012, za + 0.05, zb, RUN, 0.6);
    }
    K.g(B.plaster, BOXG, (xa + xb) / 2, (Fm + F1) / 2 - 0.3, (zL + gz0) / 2, xb - xa, 0.06, slen, 0xe8e2d6, 0.5, -ang);
    /* barandas: tramo central, tramo lateral y descanso */
    K.g(B.wood, BOXG, sx * 1.55, (F0 + Fm) / 2 + 0.95, (zc0 + zL) / 2, 0.07, 0.06, slen, 0x3a2418, 0.6, ang);
    K.g(B.wood, BOXG, sx * 2.62, (Fm + F1) / 2 + 0.95, (zL + gz0) / 2, 0.07, 0.06, slen, 0x3a2418, 0.6, -ang);
    for (let i = 0; i <= NC; i += 1) {
      const zc = zc0 - i * rn, yc = F0 + i * rr; K.bx(B.paintFlat, sx * 1.55 - 0.02, sx * 1.55 + 0.02, yc, yc + 0.95, zc - 0.02, zc + 0.02, 0x2a2420);
      const zs = zL + i * rn, ys = Fm + i * rr; K.bx(B.paintFlat, sx * 2.62 - 0.02, sx * 2.62 + 0.02, ys, ys + 0.95, zs - 0.02, zs + 0.02, 0x2a2420);
    }
    for (const [zz, yy] of [[zc0, F0], [gz0, F1]]) { K.bx(B.wood, sx * (zz === zc0 ? 1.55 : 2.62) - 0.07, sx * (zz === zc0 ? 1.55 : 2.62) + 0.07, yy, yy + 1.15, zz - 0.07, zz + 0.07, 0x3a2418, 0.6); K.g(B.chrome, new THREE.SphereGeometry(0.08, 12, 8), sx * (zz === zc0 ? 1.55 : 2.62), yy + 1.22, zz, 1, 1, 1, 0xc9a24a); }
  }
  /* baranda alrededor del vacío (galería) y del descanso */
  const rail = (x0, x1, z0, z1, F = F1) => {
    K.bx(null, x0, x1, F, F + 1.0, z0, z1, 0, 0, 'block');
    K.bx(B.wood, x0 - 0.02, x1 + 0.02, F + 0.95, F + 1.02, z0 - 0.02, z1 + 0.02, 0x3a2418, 0.6);
    const L = Math.max(x1 - x0, z1 - z0), n = Math.floor(L / 0.25);
    for (let i = 0; i <= n; i++) { const f = i / n, px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f; K.bx(B.paintFlat, px - 0.015, px + 0.015, F, F + 0.95, pz - 0.015, pz + 0.015, 0x2a2420); }
  };
  rail(-gx - 0.05, -gx + 0.03, gz0, gz1); rail(gx - 0.03, gx + 0.05, gz0, gz1); rail(-gx, gx, gz1 - 0.03, gz1 + 0.05);
  rail(-4.4, 4.4, zB - 0.03, zB + 0.05, Fm);
  for (const sx of [-1, 1]) rail(Math.min(sx * 1.6, sx * 2.6), Math.max(sx * 1.6, sx * 2.6), zL - 0.05, zL + 0.03, Fm);
  /* escalera a la terraza del techo (sube hacia el fondo desde el frente del hall alto) */
  const RF = RT + 0.42, NR = 16, rR = (RF - F1) / NR, nR = 0.3, zr0 = 8.6, rh = [-1.05, 1.05, zr0 - NR * nR - 0.05, 7.35];
  for (let i = 0; i < NR; i++) {
    const za = zr0 - (i + 1) * nR, zb = zr0 - i * nR, top = F1 + (i + 1) * rR;
    K.bx(B.plaster, -1.0, 1.0, F1, top - 0.04, za, zb, 0xece6da, 0.5, 'floor');
    K.bx(B.wood, -1.0, 1.0, top - 0.04, top, za - 0.02, zb, 0x5a3a24, 0.6);
  }
  { const al = Math.atan2(rR, nR), L2 = Math.hypot(NR * nR, RF - F1); for (const sx of [-1, 1]) { K.g(B.wood, BOXG, sx * 1.0, (F1 + RF) / 2 + 0.95, zr0 - NR * nR / 2, 0.06, 0.06, L2, 0x3a2418, 0.6, al); for (let i = 0; i <= NR; i += 2) { const zc = zr0 - i * nR, yc = F1 + i * rR; K.bx(B.paintFlat, sx * 1.0 - 0.015, sx * 1.0 + 0.015, yc, yc + 0.95, zc - 0.015, zc + 0.015, 0x2a2420); } } }
  /* fachada: dos plantas de ventanas */
  const WIN = (a, y0, wd = 1.3, hgt = 2.05, cur = null) => ({ a0: a - wd / 2, a1: a + wd / 2, y0, y1: y0 + hgt, t: 'win', shutter: 0x2f4a3a, curtain: cur });
  const fa = [-11, -6.8, -3.1, 3.1, 6.8, 11], sa = [-5.2, 5.2];
  const opsFB = (front) => {
    const o = [];
    for (const a of fa) { o.push(WIN(a, F0 + 0.85, 1.3, 2.1, 0xc8b89a)); o.push(WIN(a, F1 + 0.85, 1.3, 2.05, 0xd8c8b0)); }
    if (front) { o.push({ a0: -1.15, a1: 1.15, y0: F0, y1: F0 + 2.9, t: 'door', double: true, leaf: 0x3a2418 }); o.push(WIN(0, F1 + 0.85, 1.3, 2.05, 0xd8c8b0)); }
    else o.push({ a0: -0.6, a1: 0.6, y0: F0, y1: F0 + 2.4, t: 'door', leaf: 0x3a2418 });
    return o;
  };
  const opsS = () => { const o = []; for (const a of sa) { o.push(WIN(a, F0 + 0.85, 1.3, 2.1, 0xc8b89a)); o.push(WIN(a, F1 + 0.85, 1.3, 2.05, 0xd8c8b0)); } return o; };
  K.wall('x', D / 2 - t / 2, -W / 2, W / 2, -0.6, RT, t, { ext, int: sk(paint.hall), side: 1 }, opsFB(true), deco);
  K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, -0.6, RT, t, { ext, int: sk(paint.hall), side: -1 }, opsFB(false), deco);
  K.wall('z', -W / 2 + t / 2, -D / 2 + t, D / 2 - t, -0.6, RT, t, { ext, int: sk(paint.liv), side: -1 }, opsS(), deco);
  K.wall('z', W / 2 - t / 2, -D / 2 + t, D / 2 - t, -0.6, RT, t, { ext, int: sk(paint.din), side: 1 }, opsS(), deco);
  /* molduras, esquinas de piedra, cornisa y parapeto */
  K.bx(B.concrete, -W / 2 - 0.12, W / 2 + 0.12, F1 - 0.45, F1 - 0.2, -D / 2 - 0.12, D / 2 + 0.12, 0xe8e2d4, 0.5);
  K.bx(B.concrete, -W / 2 - 0.2, W / 2 + 0.2, RT, RT + 0.3, -D / 2 - 0.2, D / 2 + 0.2, 0xe8e2d4, 0.5);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let yy = -0.6; yy < RT - 0.3; yy += 0.6) {
    const big = Math.round((yy + 0.6) / 0.6) % 2 === 0, a = big ? 0.75 : 0.45;
    K.bx(B.concrete, sx > 0 ? W / 2 - a : -W / 2 - 0.05, sx > 0 ? W / 2 + 0.05 : -W / 2 + a, yy + 0.02, yy + 0.58, sz > 0 ? D / 2 - 0.25 : -D / 2 - 0.05, sz > 0 ? D / 2 + 0.05 : -D / 2 + 0.25, 0xdcd4c4, 0.5);
    K.bx(B.concrete, sx > 0 ? W / 2 - 0.25 : -W / 2 - 0.05, sx > 0 ? W / 2 + 0.05 : -W / 2 + 0.25, yy + 0.02, yy + 0.58, sz > 0 ? D / 2 - a : -D / 2 - 0.05, sz > 0 ? D / 2 + 0.05 : -D / 2 + a, 0xdcd4c4, 0.5);
  }
  const roofP = (x0, x1, z0, z1) => [[x0, x1, z0, rh[2]], [x0, x1, rh[3], z1], [x0, rh[0], rh[2], rh[3]], [rh[1], x1, rh[2], rh[3]]];
  for (const [a, b, c, d] of roofP(-W / 2, W / 2, -D / 2, D / 2)) { K.bx(null, a, b, RT - 0.3, RF, c, d, 0, 0, 'ceil'); K.bx(B.concrete, a, b, RT - 0.3, RT + 0.3, c, d, 0xe8e2d4, 0.5); }
  for (const [a, b, c, d] of roofP(-ix, ix, -iz, iz)) K.bx(B.plaster, a, b, RT - 0.32, RT - 0.3, c, d, 0xbcb8b0, 0.5);
  for (const [a, b, c, d] of roofP(-W / 2 + 0.35, W / 2 - 0.35, -D / 2 + 0.35, D / 2 - 0.35)) K.bx(B.vereda, a, b, RT + 0.3, RF, c, d, 0xe2d4bc);
  for (const [a, b, c, d] of [[rh[0], rh[1], rh[2], rh[2] + 0.02], [rh[0], rh[1], rh[3] - 0.02, rh[3]], [rh[0], rh[0] + 0.02, rh[2], rh[3]], [rh[1] - 0.02, rh[1], rh[2], rh[3]]]) K.bx(B.plaster, a, b, RT - 0.3, RF, c, d, 0xe8e2d6, 0.5);
  /* parapeto de la terraza con balaustrada */
  const ring = (o, i, y0, y1, bat, col, uv, kind) => {
    K.bx(bat, -W / 2 - o, W / 2 + o, y0, y1, D / 2 - i, D / 2 + o, col, uv, kind); K.bx(bat, -W / 2 - o, W / 2 + o, y0, y1, -D / 2 - o, -D / 2 + i, col, uv, kind);
    K.bx(bat, -W / 2 - o, -W / 2 + i, y0, y1, -D / 2 + i, D / 2 - i, col, uv, kind); K.bx(bat, W / 2 - i, W / 2 + o, y0, y1, -D / 2 + i, D / 2 - i, col, uv, kind);
  };
  ring(0.2, 0.35, RT + 0.3, RT + 1.0, B.plaster, 0xf3e9d6, 0.5);
  ring(0.26, 0.42, RT + 1.0, RT + 1.12, B.concrete, 0xe8e2d4, 0.5);
  ring(0.0, 0.3, RT + 1.6, RT + 1.7, B.concrete, 0xf0eadf, 0.5);
  ring(0.0, 0.35, RF, RT + 1.95, null, 0, 0, 'block');
  { const BAL = new THREE.CylinderGeometry(0.055, 0.075, 0.48, 8), side = (ax, az, bx2, bz2, skip) => { const L = Math.hypot(bx2 - ax, bz2 - az), n = Math.floor(L / 0.36); for (let i = 1; i < n; i++) { const f = i / n, px = ax + (bx2 - ax) * f, pz = az + (bz2 - az) * f; if (skip && skip(px, pz)) continue; K.g(B.concrete, BAL, px, RT + 1.36, pz, 1, 1, 1, 0xf2ece0, 0.5); } };
    const e = 0.15; side(-W / 2 + e, D / 2 - e, W / 2 - e, D / 2 - e, (px) => Math.abs(px) < 5.2); side(-W / 2 + e, -D / 2 + e, W / 2 - e, -D / 2 + e); side(-W / 2 + e, -D / 2 + e, -W / 2 + e, D / 2 - e); side(W / 2 - e, -D / 2 + e, W / 2 - e, D / 2 - e); }
  /* terraza: pérgola con sillones, mesa con sombrilla, reposeras, macetones, catalejo y guirnalda */
  K.at(0, RF, 0, 0, () => {
    for (const [x0, x1, z0, z1] of [[rh[0] - 0.05, rh[0] + 0.03, rh[2] + 0.4, rh[3]], [rh[1] - 0.03, rh[1] + 0.05, rh[2] + 0.4, rh[3]], [rh[0], rh[1], rh[3] - 0.03, rh[3] + 0.05]]) {
      K.bx(null, x0, x1, 0, 1.0, z0, z1, 0, 0, 'block'); K.bx(B.chrome, x0 - 0.01, x1 + 0.01, 0.95, 1.0, z0 - 0.01, z1 + 0.01, 0x2a2b2d);
      const alongZ = z1 - z0 > x1 - x0, L = alongZ ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(L / 0.45));
      for (let i = 0; i <= n; i++) { const f = i / n, px = alongZ ? (x0 + x1) / 2 : x0 + (x1 - x0) * f, pz = alongZ ? z0 + (z1 - z0) * f : (z0 + z1) / 2; K.bx(B.chrome, px - 0.015, px + 0.015, 0, 0.95, pz - 0.015, pz + 0.015, 0x2a2b2d); }
    }
    const px0 = -5, px1 = 5, pz0 = -8.9, pz1 = -3.4, PH = 2.65;
    for (const xx of [px0, 0, px1]) for (const zz of [pz0, pz1]) { K.bx(B.wood, xx - 0.12, xx + 0.12, 0, PH, zz - 0.12, zz + 0.12, 0x6a4a30, 0.6, 'block'); }
    for (const zz of [pz0, pz1]) K.bx(B.wood, px0 - 0.3, px1 + 0.3, PH - 0.25, PH, zz - 0.09, zz + 0.09, 0x6a4a30, 0.6);
    for (let xx = px0 - 0.2; xx <= px1 + 0.2; xx += 0.55) K.bx(B.wood, xx - 0.05, xx + 0.05, PH, PH + 0.14, pz0 - 0.4, pz1 + 0.4, 0x7a5638, 0.6);
    K.bx(null, px0 - 0.3, px1 + 0.3, PH - 0.25, PH + 0.14, pz0 - 0.4, pz1 + 0.4, 0, 0, 'ceil');
    for (let k = 0; k < 4; k++) for (let i = 0; i <= 16; i++) { const f = i / 16, xx = px0 + (px1 - px0) * f, zz = pz0 + 0.6 + k * 1.45; K.g(B.glow, new THREE.SphereGeometry(0.06, 8, 6), xx, PH - 0.32 - Math.sin(f * Math.PI * 4) ** 2 * 0.2, zz, 1, 1, 1, 0xffe2a8); }
    K.at(0, 0, -6.15, 0, () => FURN.rug(K, 5.2, 3.4, 0x2f6a72));
    K.at(-1.4, 0, -7.9, 0, () => FURN.sofa(K, 2.4, 0xe8e0d0)); K.at(1.4, 0, -7.9, 0, () => FURN.sofa(K, 2.4, 0xe8e0d0));
    K.at(0, 0, -4.4, 2, () => FURN.sofa(K, 2.6, 0xe8e0d0));
    K.at(0, 0, -6.15, 0, () => FURN.coffeeTable(K, 1.4, 0.8));
    K.at(9.6, 0, -4.2, 1, () => FURN.table(K, 2.2, 1.0, 6, 0xe8e2d6));
    K.g(B.chrome, CYL, 9.6, 1.25, -4.2, 0.03, 2.5, 0.03, 0x8a8a8a); K.g(B.plastic, new THREE.ConeGeometry(1.9, 0.6, 12), 9.6, 2.45, -4.2, 1, 1, 1, 0xd85a3a); K.g(B.plastic, new THREE.CylinderGeometry(1.9, 1.92, 0.08, 12), 9.6, 2.13, -4.2, 1, 1, 1, 0xf2ece0);
    for (let i = 0; i < 3; i++) K.at(-11.6 + i * 2.0, 0, 5.4, 0, () => {
      K.bx(B.chrome, -0.33, 0.33, 0.2, 0.26, -0.9, 0.9, 0xe8e8e8, undefined, 'furn'); K.bx(B.plastic, -0.31, 0.31, 0.26, 0.33, -0.86, 0.5, 0xf2ece0);
      K.g(B.plastic, BOXG, 0, 0.62, 0.78, 0.62, 0.07, 0.8, 0xf2ece0, undefined, -0.95); K.bx(B.plastic, -0.25, 0.25, 0.33, 0.35, -0.6, 0.2, [0x3a8ac8, 0xe8a43a, 0xd84a5a][i]);
      for (const [a, b] of [[-0.28, -0.8], [0.28, -0.8], [-0.28, 0.8], [0.28, 0.8]]) K.bx(B.chrome, a - 0.02, a + 0.02, 0, 0.22, b - 0.02, b + 0.02, 0xcccccc);
    });
    const planter = (xx, zz, lx = 1.6, lz = 0.55) => { K.bx(B.concrete, xx - lx / 2, xx + lx / 2, 0, 0.62, zz - lz / 2, zz + lz / 2, 0xcfc6b4, 0.5, 'furn'); K.bx(B.paintFlat, xx - lx / 2 + 0.05, xx + lx / 2 - 0.05, 0.6, 0.63, zz - lz / 2 + 0.05, zz + lz / 2 - 0.05, 0x4a3424); for (let k = 0; k < 3; k++) K.g(B.leaves, new THREE.SphereGeometry(0.34, 10, 8), xx + (k - 1) * lx * 0.3, 0.88, zz, 1, 1.1, 1, [0x3f6a32, 0x4a7a3a, 0x355e2c][k]); };
    for (const xx of [-11.5, -7, 7, 11.5]) planter(xx, -D / 2 + 0.75);
    for (const sx of [-1, 1]) for (const zz of [-5.5, 0, 4.5]) planter(sx * (W / 2 - 0.72), zz, 0.55, 1.6);
    for (const xx of [-9, 9]) planter(xx, D / 2 - 0.75);
    K.at(11.4, 0, 7.6, 0, () => {
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; K.g(B.wood, BOXG, Math.cos(a) * 0.22, 0.55, Math.sin(a) * 0.22, 0.04, 1.15, 0.04, 0x5a3a24, 0.6, Math.sin(a) * 0.22, 0, -Math.cos(a) * 0.22); }
      K.g(B.chrome, new THREE.CylinderGeometry(0.07, 0.09, 1.1, 14), 0.05, 1.25, 0.2, 1, 1, 1, 0xb08a3a, undefined, 0.95, 0, 0); K.g(B.chrome, new THREE.CylinderGeometry(0.03, 0.03, 0.14, 8), 0.05, 0.98, -0.28, 1, 1, 1, 0x2a2a2a, undefined, 0.95, 0, 0);
      K.bx(null, -0.35, 0.35, 0, 1.6, -0.35, 0.6, 0, 0, 'furn');
    });
    for (const [lx, lz] of [[-W / 2 + 0.75, -D / 2 + 0.75], [W / 2 - 0.75, -D / 2 + 0.75], [-W / 2 + 0.75, D / 2 - 0.75], [W / 2 - 0.75, D / 2 - 0.75]]) { K.bx(B.chrome, lx - 0.04, lx + 0.04, 0, 1.9, lz - 0.04, lz + 0.04, 0x2a2b2d); K.bx(B.glassT, lx - 0.16, lx + 0.16, 1.9, 2.3, lz - 0.16, lz + 0.16, 0xffffff); K.g(B.glow, new THREE.SphereGeometry(0.09, 10, 8), lx, 2.08, lz, 1, 1, 1, 0xffd9a0); K.bx(B.chrome, lx - 0.2, lx + 0.2, 2.3, 2.36, lz - 0.2, lz + 0.2, 0x2a2b2d); }
  });
  for (const [cx, cz] of [[-9, -4], [8, 5]]) { K.bx(B.hbrick, cx - 0.6, cx + 0.6, RT + 0.42, RT + 2.6, cz - 0.4, cz + 0.4, 0xffffff, 0.83, 'block'); K.bx(B.concrete, cx - 0.7, cx + 0.7, RT + 2.6, RT + 2.72, cz - 0.5, cz + 0.5, 0x8d8a84, 0.5); }
  /* pórtico con columnas y balcón */
  for (const cx of [-3.9, -2.1, 2.1, 3.9]) {
    K.g(B.concrete, new THREE.CylinderGeometry(0.26, 0.3, F1 - 0.2 - F0, 18), cx, (F0 + F1 - 0.2) / 2, D / 2 + 3.0, 1, 1, 1, 0xf4efe4, 0.5);
    K.bx(B.concrete, cx - 0.36, cx + 0.36, F0, F0 + 0.3, D / 2 + 2.64, D / 2 + 3.36, 0xe8e2d4, 0.5);
    K.bx(B.concrete, cx - 0.36, cx + 0.36, F1 - 0.5, F1 - 0.2, D / 2 + 2.64, D / 2 + 3.36, 0xe8e2d4, 0.5);
    K.bx(null, cx - 0.3, cx + 0.3, F0, F1 - 0.2, D / 2 + 2.7, D / 2 + 3.3, 0, 0, 'wall');
  }
  K.bx(B.concrete, -4.5, 4.5, F1 - 0.2, F1 + 0.1, D / 2, D / 2 + 3.6, 0xeee8dc, 0.5, 'floor');
  /* dinteles con frontis, repisas y faroles de la fachada */
  for (const sz of [1, -1]) for (const a of fa) for (const fy of [F0 + 0.85, F1 + 0.85]) {
    const zf = sz > 0 ? D / 2 : -D / 2 - 0.22, top = fy + (fy > F1 ? 2.05 : 2.1);
    K.bx(B.concrete, a - 0.85, a + 0.85, top + 0.02, top + 0.2, zf, zf + 0.22, 0xece6da, 0.5);
    K.bx(B.concrete, a - 0.78, a + 0.78, fy - 0.12, fy, zf - (sz > 0 ? 0 : 0.04), zf + 0.26, 0xe2dccf, 0.5);
    if (fy > F1 && sz > 0) { const ped = new THREE.Shape(); ped.moveTo(-0.9, 0); ped.lineTo(0.9, 0); ped.lineTo(0, 0.42); ped.closePath(); const pg = new THREE.ExtrudeGeometry(ped, { depth: 0.22, bevelEnabled: false }); K.g(B.concrete, pg, a, top + 0.2, D / 2, 1, 1, 1, 0xf0eadf, 0.5); }
  }
  for (const sx of [-1, 1]) {
    K.bx(B.chrome, sx * 1.75 - 0.09, sx * 1.75 + 0.09, F0 + 2.0, F0 + 2.5, D / 2, D / 2 + 0.22, 0x2a2d31);
    K.bx(B.paintFlat, sx * 1.75 - 0.13, sx * 1.75 + 0.13, F0 + 2.5, F0 + 2.95, D / 2 + 0.05, D / 2 + 0.31, 0xfff0c0);
    K.bx(B.chrome, sx * 1.75 - 0.16, sx * 1.75 + 0.16, F0 + 2.95, F0 + 3.03, D / 2 + 0.03, D / 2 + 0.34, 0x2a2d31);
    for (const px of [sx * 5.2, sx * 4.9]) {
      const pz = D / 2 + (px === sx * 5.2 ? 0.8 : 4.0);
      K.g(B.concrete, new THREE.CylinderGeometry(0.42, 0.3, 0.7, 16), px, 0.35, pz, 1, 1, 1, 0xd8d0c0, 0.5);
      K.g(B.leaves, new THREE.SphereGeometry(0.55, 14, 10), px, 1.22, pz, 1, 1.25, 1, 0x3f6a32);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.g(B.concrete, new THREE.CylinderGeometry(0.22, 0.32, 0.5, 14), sx * (W / 2 - 0.1), RT + 1.37, sz * (D / 2 - 0.1), 1, 1, 1, 0xece6da, 0.5); K.g(B.concrete, new THREE.SphereGeometry(0.26, 14, 10), sx * (W / 2 - 0.1), RT + 1.8, sz * (D / 2 - 0.1), 1, 1, 1, 0xf2ece0, 0.5); }
  { const ped = new THREE.Shape(); ped.moveTo(-5, 0); ped.lineTo(5, 0); ped.lineTo(0, 1.6); ped.closePath(); const pg = new THREE.ExtrudeGeometry(ped, { depth: 0.4, bevelEnabled: false }); K.g(B.plaster, pg, 0, RT + 1.12, D / 2 - 0.1, 1, 1, 1, 0xf3e9d6, 0.5); K.g(B.concrete, new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), 0, RT + 1.75, D / 2 + 0.32, 1, 1, 1, 0xd8b45a, 0.5, Math.PI / 2); }
  for (const [x0, x1, z0, z1] of [[-4.5, 4.5, D / 2 + 3.45, D / 2 + 3.6], [-4.5, -4.35, D / 2, D / 2 + 3.6], [4.35, 4.5, D / 2, D / 2 + 3.6]]) {
    K.bx(B.concrete, x0, x1, F1 + 0.1, F1 + 1.05, z0, z1, 0xf4efe4, 0.5, 'block');
  }
  /* paredes interiores: hall central + alas */
  const P_ops = (F) => [{ a0: 3.0, a1: 5.0, y0: F, y1: F + 2.5, t: 'door', leaf: 0x5a3a24 }, F === F0 ? { a0: -6.5, a1: -4.5, y0: F, y1: F + 2.5, t: 'door', leaf: 0x5a3a24 } : { a0: -2.8, a1: -0.9, y0: F, y1: F + 2.5, t: 'door', leaf: 0x5a3a24 }];
  for (const [F, yt, cl, cr] of [[F0, F1 - SL, paint.hall, paint.hall], [F1, RT - 0.3, paint.hall, paint.hall]]) {
    K.wall('z', -4.5, -iz, iz, F, yt, 0.2, { both: sk(cl) }, P_ops(F), deco);
    K.wall('z', 4.5, -iz, iz, F, yt, 0.2, { both: sk(cr) }, P_ops(F), deco);
    K.wall('x', 0, -ix, -4.6, F, yt, 0.2, { both: sk(F === F0 ? paint.lib : paint.game) }, [], deco);
    K.wall('x', 0, 4.6, ix, F, yt, 0.2, { both: sk(F === F0 ? paint.din : paint.study) }, [], deco);
  }
  /* revestimiento de color por ambiente (paneles finos) */
  const panel = (x0, x1, z0, z1, F, yt, c) => {
    K.bx(B.plaster, x0, x1, F + 0.15, yt, z0, z0 + 0.012, c, 0.5); K.bx(B.plaster, x0, x1, F + 0.15, yt, z1 - 0.012, z1, c, 0.5);
    K.bx(B.plaster, x0, x0 + 0.012, F + 0.15, yt, z0, z1, c, 0.5); K.bx(B.plaster, x1 - 0.012, x1, F + 0.15, yt, z0, z1, c, 0.5);
    for (const [a0, a1, b0, b1] of [[x0, x1, z0, z0 + 0.03], [x0, x1, z1 - 0.03, z1], [x0, x0 + 0.03, z0, z1], [x1 - 0.03, x1, z0, z1]]) K.bx(B.paintFlat, a0, a1, F, F + 0.15, b0, b1, 0xf4f0e8);
  };
  /* rutas para la IA */
  const dOut = K.w(0, F0, D / 2 + 5.4), dIn = K.w(0, F0, iz - 1.4), sB = K.w(0, F0, zc0 + 0.9), sL = K.w(0, Fm, zL - 0.9);
  const P0 = [dOut, dIn];
  K.room(-4.4, 4.4, -iz, iz, F0, P0, 'hall');
  const reg = (b, path, name) => { b.path = path; b.name = name; K.regions.push(b); return b; };
  reg(K.wb(-1.6, 1.6, F0 + 0.15, Fm + 0.3, zL, zc0 + 0.3), [dOut, dIn, sB], 'escalera');
  reg(K.wb(-4.4, 4.4, Fm - 0.2, Fm + 2.0, zB, zL), [dOut, dIn, sB, sL], 'descanso');
  const PU = {}, HU = {};
  for (const sx of [-1, 1]) {
    const xa = Math.min(sx * 2.6, sx * 4.4), xb = Math.max(sx * 2.6, sx * 4.4), a = K.w(sx * 3.5, Fm, zL - 0.7), b = K.w(sx * 3.5, F1, gz0 + 0.6);
    reg(K.wb(xa, xb, Fm + 0.1, F1 + 0.3, zL, gz0), [dOut, dIn, sB, sL, a], 'escalera');
    PU[sx] = [dOut, dIn, sB, sL, a, b];
    reg(K.wb(Math.min(sx * gx, sx * 4.4), Math.max(sx * gx, sx * 4.4), F1 - 0.4, F1 + 3.0, gz0, gz1), PU[sx], 'galería');
    HU[sx] = reg(K.wb(sx < 0 ? -4.4 : 0, sx < 0 ? 0 : 4.4, F1 - 0.4, F1 + 3.0, gz1, iz), [...PU[sx], K.w(sx * 3.4, F1, 2.4)], 'hall alto').path;
  }
  const rB = [...HU[1], K.w(3.4, F1, 9.1), K.w(0, F1, 9.15)];
  reg(K.wb(-1.0, 1.0, F1 + 0.1, RF + 0.2, zr0 - NR * nR, zr0), rB, 'escalera');
  reg(K.wb(-W / 2, W / 2, RF - 0.4, RF + 3.0, -D / 2, D / 2), [...rB, K.w(0, RF, zr0 - NR * nR - 0.55)], 'terraza');
  const g = (sx, front) => front ? [K.w(sx * 3.3, F0, 4.0), K.w(sx * 5.9, F0, 4.0)] : [K.w(sx * 3.1, F0, 2.4), K.w(sx * 3.1, F0, -5.5), K.w(sx * 5.9, F0, -5.5)];
  const u = (sx, front) => front ? [K.w(sx * 3.4, F1, 4.0), K.w(sx * 5.9, F1, 4.0)] : [K.w(sx * 3.4, F1, -1.85), K.w(sx * 5.9, F1, -1.85)];
  const R = {};
  R.lib = K.room(-ix, -4.6, 0.1, iz, F0, [...P0, ...g(-1, true)], 'biblioteca');
  R.liv = K.room(-ix, -4.6, -iz, -0.1, F0, [...P0, ...g(-1, false)], 'living');
  R.din = K.room(4.6, ix, 0.1, iz, F0, [...P0, ...g(1, true)], 'comedor');
  R.kit = K.room(4.6, ix, -iz, -0.1, F0, [...P0, ...g(1, false)], 'cocina');
  R.bed = K.room(-ix, -4.6, 0.1, iz, F1, [...PU[-1], ...u(-1, true)], 'dormitorio');
  R.game = K.room(-ix, -4.6, -iz, -0.1, F1, [...PU[-1], ...u(-1, false)], 'sala de juegos');
  R.suite = K.room(4.6, ix, 0.1, iz, F1, [...PU[1], ...u(1, true)], 'suite');
  R.study = K.room(4.6, ix, -iz, -0.1, F1, [...PU[1], ...u(1, false)], 'estudio');
  for (const r of Object.values(R)) r.lane = false;
  /* hall: alfombras, plantas, cuadros, arañas */
  K.at(0, F0, 5.6, 0, () => FURN.rug(K, 3.2, 5.0, 0x7a2e2a));
  let ai = 0;
  for (const sx of [-1, 1]) {
    const q = sx > 0 ? 3 : 1;
    K.at(sx * 3.9, F0, 8.6, 0, () => FURN.plant(K, 1.3)); K.at(sx * 3.9, F0, -8.9, 0, () => FURN.plant(K, 1.2));
    K.at(sx * 4.39, F0 + 1.75, 7.2, q, () => FURN.art(K, 1.1, 1.4, ai++));
    K.at(sx * 4.39, F0 + 1.75, 0.4, q, () => FURN.art(K, 1.5, 1.0, ai++));
    K.at(sx * 4.39, F1 + 1.7, 1.0, q, () => FURN.art(K, 1.6, 1.1, ai++));
    K.at(sx * 4.39, F1 + 1.7, 6.4, q, () => FURN.art(K, 1.0, 1.3, ai++));
    K.at(sx * 4.39, F1 + 1.6, 8.5, q, () => FURN.art(K, 0.9, 0.9, ai++));
    K.at(sx * 4.39, Fm + 2.35, -5.3, q, () => FURN.art(K, 1.1, 1.4, ai++));
    K.at(sx * 4.39, Fm + 3.0, -3.8, q, () => FURN.art(K, 0.9, 1.1, ai++, false));
  }
  K.at(0, F1 + 1.6, -iz + 0.01, 0, () => FURN.art(K, 3.0, 2.0, 5));
  K.at(-2.4, F0, -9.3, 0, () => FURN.sideboard(K, 1.6));
  K.at(0, F1 - SL, 5.4, 0, () => FURN.chandelier(K, 0.8));
  K.at(0, RT - 0.3, -0.9, 0, () => FURN.grandChandelier(K));
  /* biblioteca */
  for (let i = 0; i < 5; i++) K.at(-ix + 0.18, F0, 1.1 + i * 1.6, 1, () => FURN.bookcase(K, 1.2, 2.6));
  for (let i = 0; i < 3; i++) K.at(-12.0 + i * 2.35 + 0.6, F0, 0.32, 0, () => FURN.bookcase(K, 1.2, 2.6));
  K.at(-8.4, F0, 6.2, 2, () => FURN.desk(K, 1.8));
  K.at(-8.6, F0, 3.6, 0, () => FURN.rug(K, 3.6, 2.6, 0x6a2a24));
  K.at(-9.6, F0, 3.4, 1, () => FURN.armchair(K, 0x5a2a20)); K.at(-7.4, F0, 3.4, 3, () => FURN.armchair(K, 0x5a2a20));
  K.at(-8.5, F0, 3.4, 0, () => FURN.coffeeTable(K, 0.8, 0.6));
  K.at(-5.2, F0, 8.7, 0, () => FURN.lamp(K));
  /* living con chimenea y piano */
  K.at(-ix + 0.31, F0, -5.0, 1, () => FURN.fireplace(K, 2.2));
  K.at(-ix + 0.01, F0 + 2.3, -5.0, 1, () => FURN.painting(K, 1.6, 1.0, 0x2a4a5a));
  K.at(-9.2, F0, -5.0, 0, () => FURN.rug(K, 3.4, 4.2, 0xb8a070));
  K.at(-8.3, F0, -2.9, 2, () => FURN.sofa(K, 2.6, 0x3c4a5e)); K.at(-8.3, F0, -7.3, 0, () => FURN.sofa(K, 2.6, 0x3c4a5e));
  K.at(-9.4, F0, -5.0, 1, () => FURN.coffeeTable(K, 1.2, 0.7));
  K.at(-6.2, F0, -8.9, 0, () => FURN.piano(K));
  K.at(-5.3, F0, -1.0, 0, () => FURN.plant(K, 1.2));
  /* comedor */
  K.at(9.2, F0, 4.9, 1, () => FURN.table(K, 4.2, 1.2, 10, 0x3a2418));
  K.at(9.2, F0, 4.9, 1, () => FURN.rug(K, 5.4, 3.0, 0x5a2a3a));
  K.at(9.2, F1 - SL, 4.9, 0, () => FURN.chandelier(K, 0.7));
  K.at(ix - 0.25, F0, 4.9, 3, () => FURN.sideboard(K, 2.4));
  K.at(9.2, F0 + 1.75, 0.11, 0, () => FURN.painting(K, 2.2, 1.2, 0x8a5a2a));
  /* cocina */
  K.at(9.5, F0, -iz + 0.31, 0, () => FURN.counter(K, 5.0, { upper: false }));
  K.at(ix - 0.31, F0, -5.0, 3, () => FURN.counter(K, 3.0, { upper: false }));
  K.at(ix - 0.4, F0, -1.2, 3, () => FURN.fridge(K));
  K.at(8.6, F0, -4.6, 0, () => { K.bx(null, -1.1, 1.1, 0, 0.94, -0.5, 0.5, 0, 0, 'furn'); K.bx(B.paintFlat, -1.1, 1.1, 0.1, 0.9, -0.5, 0.5, 0x3a4a5a); K.bx(B.concrete, -1.15, 1.15, 0.9, 0.95, -0.55, 0.55, 0xe8e4dc, 0.5); });
  /* dormitorio */
  K.at(-9.0, F1, iz - 1.15, 2, () => FURN.bed(K, 1.8, 2.1, 0x7a6a8e));
  K.at(-10.3, F1, iz - 0.25, 2, () => FURN.nightstand(K)); K.at(-7.7, F1, iz - 0.25, 2, () => FURN.nightstand(K));
  K.at(-ix + 0.31, F1, 2.0, 1, () => FURN.wardrobe(K, 1.6, 2.3));
  K.at(-9.0, F1, 4.4, 0, () => FURN.rug(K, 3.0, 2.0, 0xd8c8b0));
  K.at(-5.4, F1, 1.0, 0, () => FURN.plant(K, 1.1));
  /* sala de juegos */
  K.at(-9.0, F1, -5.0, 0, () => FURN.billiard(K));
  K.at(-9.0, RT - 0.3, -5.0, 0, () => { FURN.chandelier(K, 0.5); });
  K.at(-ix + 0.24, F1, -5.0, 1, () => FURN.tv(K, 2.0));
  K.at(-7.6, F1, -iz + 0.47, 0, () => FURN.sofa(K, 2.4, 0x8a3a32));
  K.at(-12.6, F1, -1.0, 0, () => FURN.bookcase(K, 1.0, 2.2));
  /* suite */
  K.at(9.2, F1, iz - 1.2, 2, () => FURN.bed(K, 2.0, 2.2, 0xc8a070));
  K.at(7.9, F1, iz - 0.25, 2, () => FURN.nightstand(K)); K.at(10.5, F1, iz - 0.25, 2, () => FURN.nightstand(K));
  K.at(ix - 0.31, F1, 3.6, 3, () => FURN.wardrobe(K, 2.0, 2.3));
  K.at(9.2, F1, 1.2, 0, () => FURN.sofa(K, 2.0, 0xb59b74));
  K.at(9.2, F1, 5.4, 0, () => FURN.rug(K, 3.4, 2.4, 0x8a6a8e));
  /* estudio con bañera y escritorio */
  K.at(ix - 0.42, F1, -7.5, 3, () => FURN.bathtub(K));
  K.at(7.6, F1, -1.2, 2, () => FURN.desk(K, 1.8));
  K.at(10.5, F1, -0.42, 2, () => FURN.bookcase(K, 1.6, 2.2));
  K.at(6.2, F1, -8.9, 0, () => FURN.plant(K, 1.2));
  K.at(9.0, F1, -5.0, 0, () => FURN.rug(K, 2.6, 2.0, 0x2f5a6a));
  const spots = {};
  for (const [k, r] of Object.entries(R)) spots[k] = K.spots(r, 3, 0, 0.5);
  spots.hall = K.spots({ x0: -4.3, x1: 4.3, z0: 1.4, z1: iz - 0.3, F: F0 }, 2, 1.7, 0.5);
  spots.hallU = K.spots({ x0: -4.3, x1: 4.3, z0: 1.6, z1: iz - 0.3, F: F1 }, 2, 2.0, 0.5);
  spots.roof = K.spots({ x0: -W / 2 + 0.8, x1: W / 2 - 0.8, z0: -D / 2 + 0.8, z1: D / 2 - 0.8, F: RF }, 3, 1.6, 0.5);
  return { solids: K.solids, regions: K.regions, spots, foot: K.wb(-W / 2 - 0.3, W / 2 + 0.3, 0, 1, -D / 2 - 0.3, D / 2 + 4.4), F0, F1, top: RT + 1.12 };
}
/* postes de luz con cables, faroles */
/* ---------- Fortaleza en ruinas ---------- */
export function addFortress(B, x, y, z, ry, H) {
  const K = new Kit(B, x, y, z, ry), stone = 0xb9b2a6, dark = 0x8f887c;
  const st = (x0, x1, y0, y1, z0, z1, c = stone, kind = 'wall') => K.bx(B.rock, x0, x1, y0, y1, z0, z1, c, 0.55, kind);
  const merlons = (x0, x1, z0, z1, yTop) => { const alongX = x1 - x0 > z1 - z0, L = alongX ? x1 - x0 : z1 - z0, n = Math.floor(L / 1.6); for (let i = 0; i < n; i++) { if (i % 2) continue; const a = (alongX ? x0 : z0) + i * L / n; alongX ? K.bx(B.rock, a, a + L / n, yTop, yTop + 0.9, z0, z1, stone, 0.55) : K.bx(B.rock, x0, x1, yTop, yTop + 0.9, a, a + L / n, stone, 0.55); } };
  /* muralla exterior de 44 x 44 con portón al frente (+z) y brechas */
  const R = 22, T = 1.6, WH = 7;
  const seg = (x0, x1, z0, z1, h) => { st(x0, x1, H(x0, z0) - 3 - y, h, z0, z1); merlons(x0, x1, z0, z1, h); };
  seg(-R, -2.4, R - T, R, WH); seg(2.4, R, R - T, R, WH); K.bx(B.rock, -2.6, 2.6, 4.6, WH, R - T, R, stone, 0.55, 'wall');
  seg(-R, -6, -R, -R + T, WH); seg(-6, 3, -R, -R + T, 3.2); seg(3, R, -R, -R + T, WH);
  seg(-R, -R + T, -R + T, 6, WH); seg(-R, -R + T, 6, 11, 2.6); seg(-R, -R + T, 11, R - T, WH);
  seg(R - T, R, -R + T, R - T, WH);
  for (const sx of [-1, 1]) K.g(B.wood, BOXG, sx * 1.25, 2.3, R - T / 2, 2.4, 4.6, 0.12, 0x4a2e1c, 0.6, 0, sx * 1.2);
  /* torres en las esquinas */
  const towers = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tx = sx * (R - 1.5), tz = sz * (R - 1.5), hh = sx > 0 && sz < 0 ? 6.5 : 11;
    K.g(B.rock, new THREE.CylinderGeometry(3.2, 3.6, hh + 3, 18), tx, hh / 2 - 1.5, tz, 1, 1, 1, stone, 0.55);
    for (let i = 0; i < 9; i++) { if (i % 2) continue; const a0 = i / 9 * Math.PI * 2; K.g(B.rock, BOXG, tx + Math.cos(a0) * 3.0, hh + 0.45, tz + Math.sin(a0) * 3.0, 1.4, 0.9, 0.7, stone, 0.55, 0, -a0); }
    towers.push(K.w(tx, hh, tz).toArray().concat([3.4]));
  }
  /* escalera de piedra hasta el adarve, contra la muralla izquierda */
  for (let i = 0; i < 18; i++) { const top = (i + 1) * (WH - 0.4) / 18; st(-R + T, -R + T + 2.2, -1, top, 8 - i * 0.62 - 0.62, 8 - i * 0.62, dark, 'floor'); }
  K.bx(B.rock, -R + T, -R + T + 3.2, WH - 0.5, WH - 0.3, -8.2, -3.0, dark, 0.55, 'floor');
  /* torre del homenaje: dos plantas, escalera interna y almena */
  const KW = 14, KD = 14, t = 0.6, F0 = 0.3, F1 = F0 + 4.4, RT = F1 + 4.2, ix = KW / 2 - t, iz = KD / 2 - t, kz = -4;
  K.at(0, 0, kz, 0, () => {
    st(-KW / 2 - 0.2, KW / 2 + 0.2, -3, F0, -KD / 2 - 0.2, KD / 2 + 0.2, dark, 'floor');
    K.bx(B.wood, -ix, ix, F0 - 0.01, F0 + 0.006, -iz, iz, 0x6a4a30, 0.6);
    const slit = (a, yy) => ({ a0: a - 0.28, a1: a + 0.28, y0: yy, y1: yy + 1.5, t: 'win' });
    const skS = { ext: { b: B.rock, c: stone, u: 0.55 }, int: { b: B.rock, c: 0x9c958a, u: 0.55 } };
    K.wall('x', KD / 2 - t / 2, -KW / 2, KW / 2, -1, RT, t, { ...skS, side: 1 }, [{ a0: -1.1, a1: 1.1, y0: F0, y1: F0 + 3, t: 'door', double: true, leaf: 0x3a2418 }, slit(-4, F0 + 1.2), slit(4, F0 + 1.2), slit(-4, F1 + 1.1), slit(0, F1 + 1.1), slit(4, F1 + 1.1)], { trim: 0x6a6258 });
    K.wall('x', -KD / 2 + t / 2, -KW / 2, KW / 2, -1, RT, t, { ...skS, side: -1 }, [slit(-3, F0 + 1.2), slit(3, F0 + 1.2), slit(-3, F1 + 1.1), slit(3, F1 + 1.1)], { trim: 0x6a6258 });
    K.wall('z', -KW / 2 + t / 2, -KD / 2 + t, KD / 2 - t, -1, RT, t, { ...skS, side: -1 }, [slit(0, F1 + 1.1)], { trim: 0x6a6258 });
    K.wall('z', KW / 2 - t / 2, -KD / 2 + t, KD / 2 - t, -1, RT, t, { ...skS, side: 1 }, [slit(-3, F0 + 1.2), slit(3, F0 + 1.2), slit(-3, F1 + 1.1), slit(3, F1 + 1.1)], { trim: 0x6a6258 });
    /* escalera interna a lo largo de la pared izquierda: sube de adelante hacia atrás */
    const NS = 16, z0s = 4.6, run = 0.56, rise = (F1 - F0) / NS;
    for (let i = 0; i < NS; i++) { const za = z0s - (i + 1) * run, zb = z0s - i * run, top = F0 + (i + 1) * rise; st(-ix, -ix + 2, F0, top - 0.05, za, zb, dark, 'floor'); K.bx(B.wood, -ix, -ix + 2, top - 0.05, top, za - 0.02, zb, 0x5a3a24, 0.6); }
    const hz0 = z0s - NS * run;
    for (const [x0, x1, za, zb] of [[-ix + 2.1, ix, -iz, iz], [-ix, -ix + 2.1, -iz, hz0], [-ix, -ix + 2.1, z0s + 0.1, iz]]) { st(x0, x1, F1 - 0.4, F1, za, zb, dark, 'floor'); K.bx(B.wood, x0, x1, F1, F1 + 0.006, za, zb, 0x5e3e26, 0.6); }
    K.bx(null, -ix + 2.1, -ix + 2.18, F1, F1 + 1.0, hz0 + 0.9, z0s + 0.1, 0, 0, 'block');
    for (let zz = hz0 + 0.9; zz < z0s; zz += 0.5) K.bx(B.wood, -ix + 2.1, -ix + 2.16, F1, F1 + 1.0, zz - 0.03, zz + 0.03, 0x3a2418, 0.6);
    K.bx(B.wood, -ix + 2.08, -ix + 2.2, F1 + 0.95, F1 + 1.03, hz0 + 0.9, z0s + 0.1, 0x3a2418, 0.6);
    /* techo-almena */
    st(-KW / 2, KW / 2, RT - 0.4, RT, -KD / 2, KD / 2, dark, 'ceil');
    merlons(-KW / 2, KW / 2, KD / 2 - 0.6, KD / 2, RT); merlons(-KW / 2, KW / 2, -KD / 2, -KD / 2 + 0.6, RT); merlons(-KW / 2, -KW / 2 + 0.6, -KD / 2, KD / 2, RT); merlons(KW / 2 - 0.6, KW / 2, -KD / 2, KD / 2, RT);
    K.g(B.wood, CYL, 4, RT + 3, 4, 0.08, 6, 0.08, 0x4a2e1c, 0.6); K.bx(B.paintFlat, 4.08, 4.12, RT + 4.4, RT + 5.9, 4, 6.2, 0x8a1f2a);
    /* interior: mesa larga, barriles, armería, braseros */
    K.at(2.5, F0, 1.5, 1, () => FURN.table(K, 3.2, 1.0, 6, 0x4a2e1c));
    for (const [bx, bz] of [[5.6, -5.6], [5.6, -4.6], [4.6, -5.6]]) K.at(bx, F0, bz, 0, () => { K.bx(null, -0.35, 0.35, 0, 1.0, -0.35, 0.35, 0, 0, 'furn'); K.g(B.wood, new THREE.CylinderGeometry(0.33, 0.36, 1.0, 14), 0, 0.5, 0, 1, 1, 1, 0x7a5232, 0.6); K.g(B.chrome, new THREE.TorusGeometry(0.34, 0.02, 6, 20), 0, 0.25, 0, 1, 1, 1, 0x55595e, undefined, Math.PI / 2); K.g(B.chrome, new THREE.TorusGeometry(0.34, 0.02, 6, 20), 0, 0.75, 0, 1, 1, 1, 0x55595e, undefined, Math.PI / 2); });
    K.at(ix - 0.2, F1, 0, 3, () => FURN.bookcase(K, 1.6, 2.2));
    K.at(1, F1, -4.5, 0, () => FURN.rug(K, 4, 3, 0x6a1f24));
    K.at(-ix + 0.01, F1 + 1.8, -5.5, 1, () => FURN.painting(K, 1.2, 0.9, 0x6a1f24));
    K.room(-ix, ix, -iz, iz, F0, [K.w(0, F0, KD / 2 + 3), K.w(0, F0, iz - 1.2)], 'torre');
    const stair = K.wb(-ix, -ix + 2, F0 - 0.5, F1 - 0.1, hz0, z0s + 0.4); stair.path = [K.w(0, F0, KD / 2 + 3), K.w(0, F0, iz - 1.2), K.w(-ix + 1, F0, z0s + 1.0)]; stair.name = 'escalera'; K.regions.push(stair);
    const up = K.wb(-ix, ix, F1 - 0.4, F1 + 3, -iz, iz); up.path = [...stair.path, K.w(-ix + 1, F1, hz0 - 0.9)]; up.name = 'torre alta'; K.regions.push(up);
  });
  /* patio: pozo, escombros, estandartes */
  K.g(B.rock, new THREE.CylinderGeometry(1.2, 1.3, 1.0, 18, 1, true), 9, 0.5, 9, 1, 1, 1, stone, 0.55); K.bx(null, 7.8, 10.2, 0, 1, 7.8, 10.2, 0, 0, 'furn');
  K.g(B.glass, new THREE.CylinderGeometry(1.05, 1.05, 0.02, 16), 9, 0.6, 9);
  for (const sx of [-1, 1]) { K.g(B.wood, CYL, sx * 2.1, 3.0, 9, 0.06, 6, 0.06, 0x4a2e1c, 0.6); K.bx(B.paintFlat, sx * 2.1 - 0.02, sx * 2.1 + 0.02, 3.2, 5.6, 9.06, 10.4, 0x8a1f2a); }
  const keepSpot = K.w(2.8, F1, kz - 3.2);
  return { solids: K.solids, regions: K.regions, towers, secret: { x: keepSpot.x, y: keepSpot.y, z: keepSpot.z }, spots: K.spots({ x0: -ix, x1: ix, z0: -iz + kz, z1: iz + kz, F: F0, lane: false }, 2, 0, 0.6), foot: K.wb(-R, R, 0, 1, -R, R), keepFoot: K.wb(-KW / 2, KW / 2, 0, 1, kz - KD / 2, kz + KD / 2) };
}

/* ---------- granja: galpón y silos ---------- */
export function addBarn(B, x, y, z, ry) {
  const K = new Kit(B, x, y, z, ry), W = 12, D = 18, t = 0.25, F = 0.2, WH = 6.2, red = 0x8a2a22;
  const ext = { b: B.wood, c: red, u: 0.6 }, int = { b: B.wood, c: 0x7a4a30, u: 0.6 };
  K.bx(B.concrete, -W / 2 - 0.05, W / 2 + 0.05, -2.5, F, -D / 2 - 0.05, D / 2 + 0.05, 0x8d8a84, 0.5, 'floor');
  K.bx(B.wood, -W / 2 + t, W / 2 - t, F - 0.01, F + 0.006, -D / 2 + t, D / 2 - t, 0x8a6a44, 0.6);
  K.wall('x', D / 2 - t / 2, -W / 2, W / 2, -0.4, WH, t, { ext, int, side: 1 }, [{ a0: -2.2, a1: 2.2, y0: F, y1: F + 4.2, t: 'gap' }], { trim: 0xf0ede6 });
  K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, -0.4, WH, t, { ext, int, side: -1 }, [{ a0: -0.6, a1: 0.6, y0: F, y1: F + 2.3, t: 'door', leaf: 0xf0ede6 }], { trim: 0xf0ede6 });
  for (const sd of [-1, 1]) K.wall('z', sd * (W / 2 - t / 2), -D / 2 + t, D / 2 - t, -0.4, WH, t, { ext, int, side: sd }, [-5, 0, 5].map((a) => ({ a0: a - 0.6, a1: a + 0.6, y0: F + 1.6, y1: F + 2.7, t: 'win' })), { trim: 0xf0ede6 });
  for (const sx of [-1, 1]) K.bx(B.paintFlat, sx * 2.25 - 0.08, sx * 2.25 + 0.08, F, F + 4.3, D / 2, D / 2 + 0.06, 0xf0ede6);
  K.bx(B.paintFlat, -2.3, 2.3, F + 4.2, F + 4.36, D / 2, D / 2 + 0.06, 0xf0ede6);
  const tri = (sp, h2) => { const sh = new THREE.Shape(); sh.moveTo(-sp / 2, 0); sh.lineTo(sp / 2, 0); sh.lineTo(0, h2); sh.closePath(); return sh; };
  const rh = 3.6, roof = new THREE.ExtrudeGeometry(tri(W + 1.2, rh + 0.6 * rh / (W / 2)), { depth: D + 1, bevelEnabled: false }); roof.translate(0, -0.6 * rh / (W / 2), -(D + 1) / 2);
  { const ruv = roof.attributes.uv, rp = roof.attributes.position; for (let i = 0; i < rp.count; i++) ruv.setXY(i, rp.getZ(i) * 0.42, Math.abs(rp.getX(i)) * 0.5 + rp.getY(i) * 0.2); }
  K.g(B.tiles, roof, 0, WH + 0.05, 0, 1, 1, 1, 0x7a7a7a, 0);
  const gable = new THREE.ExtrudeGeometry(tri(W, rh), { depth: D - 0.02, bevelEnabled: false }); gable.translate(0, 0, -(D - 0.02) / 2);
  K.g(B.wood, gable, 0, WH, 0, 1, 1, 1, red, 0.6);
  K.bx(B.wood, -W / 2 + t, W / 2 - t, WH - 0.04, WH, -D / 2 + t, D / 2 - t, 0x6a4a30, 0.6);
  K.bx(null, -W / 2, W / 2, WH, WH + rh * 0.55, -D / 2, D / 2, 0, 0, 'ceil');
  /* fardos de heno y cajones */
  const bale = (bx, by, bz, rot) => K.at(bx, F + by, bz, rot, () => { K.bx(null, -0.6, 0.6, 0, 0.55, -0.45, 0.45, 0, 0, 'furn'); K.bx(B.paintFlat, -0.6, 0.6, 0, 0.55, -0.45, 0.45, 0xd8b85a); K.bx(B.paintFlat, -0.3, -0.26, 0, 0.56, -0.46, 0.46, 0x8a6a2a); K.bx(B.paintFlat, 0.26, 0.3, 0, 0.56, -0.46, 0.46, 0x8a6a2a); });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3 - (i % 2); j++) bale(-4.2, j * 0.55, -6.5 + i * 1.0, 1);
  for (let i = 0; i < 5; i++) bale(4.3, 0, -7 + i * 1.3, 1);
  for (let i = 0; i < 3; i++) bale(4.3, 0.55, -6.4 + i * 1.3, 1);
  for (const [cx, cz] of [[-4.5, 3.5], [-3.6, 3.5], [-4.1, 4.4]]) K.at(cx, F, cz, 0, () => { K.bx(null, -0.4, 0.4, 0, 0.8, -0.4, 0.4, 0, 0, 'furn'); K.bx(B.wood, -0.4, 0.4, 0, 0.8, -0.4, 0.4, 0xb08a5a, 0.6); });
  K.room(-W / 2 + t, W / 2 - t, -D / 2 + t, D / 2 - t, F, [K.w(0, F, D / 2 + 2.5), K.w(0, F, D / 2 - 1.5)], 'galpón').lane = false;
  const sp = K.spots(K.rooms[0], 3, 0, 0.6);
  return { solids: K.solids, regions: K.regions, spots: sp, foot: K.wb(-W / 2, W / 2, 0, 1, -D / 2, D / 2) };
}
export function addSilo(B, x, y, z, r = 3, h = 13) {
  B.chrome.add(new THREE.CylinderGeometry(r, r, h, 24, 1), mtx(x, y + h / 2 - 1, z), 0xb8bcc0);
  for (let i = 1; i < 6; i++) B.rubber.add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.08, 24, 1, true), mtx(x, y - 1 + i * h / 6, z), 0x6a6e72);
  B.chrome.add(new THREE.ConeGeometry(r * 1.06, r * 0.8, 24), mtx(x, y + h - 1 + r * 0.4, z), 0x9a9ea2);
  for (let i = 0; i < Math.floor(h / 0.5); i++) B.chrome.add(BOXG, mtx(x + r + 0.12, y + i * 0.5, z, 0, 0, 0, 0.04, 0.04, 0.5), 0x55595e);
}
/* ---------- Isla Perdida: altar, muelle y un barco encallado ---------- */
export function addAltar(B, x, y, z) {
  const K = new Kit(B, x, y, z, 0), st = 0xa8a090;
  for (let i = 0; i < 3; i++) { const r = 4.6 - i * 1.3; K.bx(B.rock, -r, r, -2, 0.45 * (i + 1), -r, r, st, 0.55, 'floor'); }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    K.bx(B.rock, sx * 3.7 - 0.45, sx * 3.7 + 0.45, 0, 4.2, sz * 3.7 - 0.45, sz * 3.7 + 0.45, 0x8f887c, 0.55, 'wall');
    K.bx(B.paintFlat, sx * 3.7 - 0.47, sx * 3.7 + 0.47, 2.6, 2.75, sz * 3.7 - 0.47, sz * 3.7 + 0.47, GLWc(0xff2b4e));
    K.bx(B.rock, sx * 3.7 - 0.6, sx * 3.7 + 0.6, 4.2, 4.45, sz * 3.7 - 0.6, sz * 3.7 + 0.6, st, 0.55);
  }
  return { solids: K.solids, top: y + 1.35 };
}
const GLWc = (hex) => new THREE.Color(hex);
export function addDock(B, x, y, z, ang, len = 22) {
  const c = Math.cos(ang), s = Math.sin(ang);
  for (let i = 0; i < len; i += 0.5) B.wood.add(BOXG, mtx(x + c * i, y, z + s * i, 0, -ang, 0, 0.42, 0.08, 2.6), 0x8a6a44, 0.6);
  for (let i = 0; i < len; i += 3) for (const sd of [-1, 1]) B.wood.add(CYL, mtx(x + c * i - s * sd * 1.2, y - 1.5, z + s * i + c * sd * 1.2, 0, 0, 0, 0.13, 3.4, 0.13), 0x5a3e28, 0.6);
}
export function addWreck(B, x, y, z, ang) {
  const hull = new THREE.CylinderGeometry(2.2, 2.2, 11, 16, 1, true, Math.PI / 2, Math.PI);
  B.wood.add(hull, mtx(x, y + 1.0, z, Math.PI / 2, ang, 0.35), 0x6a4a30, 0.6);
  B.wood.add(BOXG, mtx(x, y + 1.0, z, 0, ang, 0.35, 0.3, 0.2, 10.5), 0x4a3020, 0.6);
  B.wood.add(CYL, mtx(x + Math.sin(ang) * 1.5, y + 4.2, z + Math.cos(ang) * 1.5, 0.25, 0, 0.6, 0.16, 7, 0.16), 0x4a3020, 0.6);
  B.paintFlat.add(BOXG, mtx(x + Math.sin(ang) * 1.6 + 0.8, y + 5, z + Math.cos(ang) * 1.6, 0.2, ang, 0.5, 0.05, 3.2, 2.4), 0xd8cfb8);
}
/* ---------- jardín de la mansión (isla): bodega en el sótano, pasadizo secreto, quincho y pileta ---------- */
export function addMansionGrounds(B, x, y, z) {
  const K = new Kit(B, x, y, z, 0), yC = -3.4, NS = 13, rise = 3.4 / NS, run = 6 / NS;
  const holes = [], unders = [], pools = [];
  const wallC = 0xb8b2a6, brick = 0xffffff;
  const lamp = (lx, ly, lz) => { K.bx(B.chrome, lx - 0.02, lx + 0.02, ly, ly + 0.4, lz - 0.02, lz + 0.02, 0x2a2b2d); K.g(B.glow, new THREE.SphereGeometry(0.09, 10, 8), lx, ly - 0.05, lz, 1, 1, 1, 0xffd9a0); };
  /* escalera exterior que baja a la bodega */
  for (let i = 0; i < NS; i++) { const xa = 11.5 - (i + 1) * run, xb = 11.5 - i * run, tp = -(i + 1) * rise; K.bx(B.concrete, xa, xb, yC - 0.3, tp, -13.0, -11.6, 0xc8c2b6, 0.5, 'floor'); }
  K.bx(B.concrete, 4.0, 5.5, yC - 0.3, yC, -13.0, -9.4, 0xa8a49c, 0.5, 'floor');
  K.bx(B.concrete, 3.7, 11.5, yC - 0.3, 0.06, -13.3, -13.0, wallC, 0.5, 'wall');
  K.bx(B.concrete, 5.5, 11.5, yC - 0.3, 0.06, -11.6, -11.3, wallC, 0.5, 'wall');
  K.bx(B.concrete, 3.7, 4.0, yC - 0.3, 0.06, -13.3, -9.4, wallC, 0.5, 'wall');
  K.bx(B.concrete, 5.5, 5.8, yC - 0.3, -0.6, -11.3, -9.4, wallC, 0.5, 'wall');
  K.bx(B.concrete, 3.7, 5.8, -0.6, 0.02, -11.6, -10.1, 0xb4aea2, 0.5, 'floor');
  for (const [z0, z1] of [[-13.25, -13.1], [-11.5, -11.35]]) { K.bx(null, 4.0, 11.3, 0, 1.0, z0, z1, 0, 0, 'block'); K.bx(B.chrome, 4.0, 11.3, 0.95, 1.02, z0, z1, 0x2a2d31); for (let xx = 4.1; xx < 11.3; xx += 0.9) K.bx(B.chrome, xx - 0.025, xx + 0.025, 0, 0.95, z0, z1, 0x2a2d31); }
  K.bx(null, 3.75, 3.9, 0, 1.0, -13.25, -11.35, 0, 0, 'block'); K.bx(B.chrome, 3.75, 3.9, 0.95, 1.02, -13.25, -11.35, 0x2a2d31);
  holes.push(K.wb(4.0, 11.5, -4, 1, -13.0, -11.6));
  unders.push(K.wb(3.7, 5.8, -4, 0, -11.6, -9.4));
  /* bodega: ladrillo, barricas, estantes de vino y mesa de degustación */
  const bx0 = 4.0, bx1 = 13.2, bz0 = -9.4, bz1 = -2.6;
  K.bx(B.concrete, 3.7, 13.5, yC - 0.3, yC, bz0 - 0.3, bz1 + 0.3, 0x8a7a6a, 0.5, 'floor');
  K.bx(B.tiles, bx0, bx1, yC - 0.005, yC + 0.008, bz0, bz1, 0xb08a6a);
  K.bx(B.hbrick, 5.5, 13.5, yC, -0.55, bz0 - 0.3, bz0, brick, 0.83, 'wall');
  K.bx(B.hbrick, 3.7, 13.5, yC, -0.55, bz1, bz1 + 0.3, brick, 0.83, 'wall');
  K.bx(B.hbrick, bx1, bx1 + 0.3, yC, -0.55, bz0, bz1, brick, 0.83, 'wall');
  K.bx(B.hbrick, 3.7, bx0, yC, -0.55, bz0, -7.0, brick, 0.83, 'wall'); K.bx(B.hbrick, 3.7, bx0, yC, -0.55, -5.6, bz1, brick, 0.83, 'wall');
  K.bx(B.hbrick, 3.7, bx0, yC + 2.3, -0.55, -7.0, -5.6, brick, 0.83, 'wall');
  K.bx(B.plaster, 3.7, 13.5, -0.65, -0.55, bz0 - 0.3, bz1 + 0.3, 0xd8cfc0, 0.5, 'ceil');
  for (let xx = 5; xx < 13; xx += 1.8) K.bx(B.wood, xx - 0.12, xx + 0.12, -0.9, -0.65, bz0, bz1, 0x4a3426, 0.6);
  unders.push(K.wb(3.7, 13.5, -4, 0, bz0 - 0.3, bz1 + 0.3));
  /* estantes con botellas contra la pared norte y la del este */
  const rack = (cx2, cz2, q, L) => K.at(cx2, yC, cz2, q, () => {
    K.bx(null, -L / 2, L / 2, 0, 2.2, -0.25, 0.25, 0, 0, 'furn');
    K.bx(B.wood, -L / 2, L / 2, 0, 2.2, -0.25, -0.2, 0x5a3a24, 0.6);
    for (let k = 0; k <= 4; k++) K.bx(B.wood, -L / 2, L / 2, k * 0.52, k * 0.52 + 0.05, -0.25, 0.25, 0x6b4a32, 0.6);
    for (let k = 0; k <= Math.round(L / 0.6); k++) { const xx = -L / 2 + k * (L / Math.round(L / 0.6)); K.bx(B.wood, xx - 0.03, xx + 0.03, 0, 2.2, -0.25, 0.25, 0x5a3a24, 0.6); }
    for (let k = 0; k < 4; k++) for (let q2 = 0; q2 < Math.floor(L / 0.12); q2++) { if ((q2 * 7 + k * 3) % 5 === 0) continue; K.g(B.glass, new THREE.CylinderGeometry(0.04, 0.04, 0.42, 8), -L / 2 + 0.08 + q2 * 0.12, k * 0.52 + 0.27, 0.02, 1, 1, 1, null, undefined, Math.PI / 2, 0, 0); K.g(B.paintFlat, new THREE.CylinderGeometry(0.041, 0.041, 0.02, 8), -L / 2 + 0.08 + q2 * 0.12, k * 0.52 + 0.27, 0.235, 1, 1, 1, (q2 + k) % 3 ? 0x5a1a22 : 0xd8c070, undefined, Math.PI / 2, 0, 0); }
  });
  rack(8.6, bz1 - 0.3, 0, 7.6); rack(bx1 - 0.3, -6.0, 3, 5.6);
  for (let i = 0; i < 5; i++) { const xx = 6.8 + i * 1.25; K.g(B.wood, new THREE.CylinderGeometry(0.5, 0.5, 0.95, 18), xx, yC + 0.55, bz0 + 0.65, 1, 1, 1, 0x7a5232, 0.6, Math.PI / 2, 0, 0); K.g(B.chrome, new THREE.TorusGeometry(0.5, 0.025, 6, 20), xx, yC + 0.55, bz0 + 0.4, 1, 1, 1, 0x2a2b2d, undefined, 0, 0, 0); K.g(B.chrome, new THREE.TorusGeometry(0.5, 0.025, 6, 20), xx, yC + 0.55, bz0 + 0.9, 1, 1, 1, 0x2a2b2d, undefined, 0, 0, 0); }
  K.bx(null, 6.2, 12.4, yC, yC + 1.1, bz0, bz0 + 1.2, 0, 0, 'furn');
  K.at(8.4, yC, -6.2, 0, () => FURN.table(K, 2.0, 0.9, 4, 0x4a3426));
  for (const xx of [6.5, 9.5, 12]) lamp(xx, -1.3, -6.0);
  const RB = K.room(bx0, bx1, bz0, bz1, yC, [K.w(12.6, 0, -12.3), K.w(4.75, yC, -12.3), K.w(4.75, yC, -10.3), K.w(4.75, yC, -8.7)], 'bodega'); RB.lane = false;
  /* pasadizo secreto: un estante que gira y un túnel hasta el quincho */
  K.at(4.0, yC, -5.6, 0, () => { K.g(B.wood, new THREE.BoxGeometry(1.4, 2.2, 0.22), 0.55, 1.1, -0.55, 1, 1, 1, 0x5a3a24, 0.6, 0, 0.9, 0); });
  const tx0 = -19, tz0 = -7.0, tz1 = -5.6;
  K.bx(B.concrete, tx0, 4.0, yC - 0.3, yC, tz0 - 0.3, tz1 + 0.3, 0x7a6e60, 0.5, 'floor');
  K.bx(B.concrete, tx0, 4.0, yC, yC + 2.4, tz0 - 0.3, tz0, 0x8a8074, 0.5, 'wall'); K.bx(B.concrete, tx0, 4.0, yC, yC + 2.4, tz1, tz1 + 0.3, 0x8a8074, 0.5, 'wall');
  K.bx(B.concrete, tx0, 4.0, yC + 2.4, yC + 2.6, tz0 - 0.3, tz1 + 0.3, 0x6e6458, 0.5, 'ceil');
  for (let xx = tx0 + 1; xx < 4; xx += 2.2) { K.bx(B.wood, xx - 0.1, xx + 0.1, yC, yC + 2.4, tz0, tz0 + 0.12, 0x4a3426, 0.6); K.bx(B.wood, xx - 0.1, xx + 0.1, yC, yC + 2.4, tz1 - 0.12, tz1, 0x4a3426, 0.6); K.bx(B.wood, xx - 0.1, xx + 0.1, yC + 2.28, yC + 2.4, tz0, tz1, 0x4a3426, 0.6); }
  for (let xx = tx0 + 2; xx < 3; xx += 5) lamp(xx, yC + 2.0, (tz0 + tz1) / 2);
  unders.push(K.wb(tx0, 4.0, -4, 0, tz0 - 0.3, tz1 + 0.3));
  for (let i = 0; i < NS; i++) { const xa = tx0 - (i + 1) * run, xb = tx0 - i * run, tp = yC + (i + 1) * rise; K.bx(B.concrete, xa, xb, yC - 0.3, tp, tz0, tz1, 0xa8a49c, 0.5, 'floor'); }
  K.bx(B.concrete, tx0 - 6.1, tx0, yC - 0.3, 0.04, tz0 - 0.3, tz0, 0x8a8074, 0.5, 'wall'); K.bx(B.concrete, tx0 - 6.1, tx0, yC - 0.3, 0.04, tz1, tz1 + 0.3, 0x8a8074, 0.5, 'wall');
  holes.push(K.wb(tx0 - 6, tx0, -4, 1, tz0, tz1));
  const tR = K.wb(tx0 - 6, 4.0, yC - 0.5, -0.4, tz0, tz1); tR.path = [K.w(tx0 - 7.0, 0.1, (tz0 + tz1) / 2), K.w(tx0 + 0.4, yC, (tz0 + tz1) / 2), K.w(-4, yC, (tz0 + tz1) / 2)]; tR.name = 'pasadizo'; K.regions.push(tR);
  const RT = { x0: tx0 + 0.5, x1: 3.5, z0: tz0, z1: tz1, F: yC, name: 'pasadizo' }; K.rooms.push(RT);
  /* quincho: techo sobre postes, parrilla de ladrillo, mesa larga y la trampa del pasadizo */
  const qx0 = -29.5, qx1 = -18.5, qz0 = -14, qz1 = -4, QF = 0.12;
  K.bx(B.tiles, qx0, qx1, -0.4, QF, qz0, tz0, 0xc8b49a, 0.5, 'floor'); K.bx(B.tiles, qx0, qx1, -0.4, QF, tz1, qz1, 0xc8b49a, 0.5, 'floor');
  K.bx(B.tiles, qx0, tx0 - 6, -0.4, QF, tz0, tz1, 0xc8b49a, 0.5, 'floor'); K.bx(B.tiles, tx0, qx1, -0.4, QF, tz0, tz1, 0xc8b49a, 0.5, 'floor');
  for (const [px, pz] of [[qx0 + 0.15, qz0 + 0.15], [qx1 - 0.15, qz0 + 0.15], [qx0 + 0.15, qz1 - 0.15], [qx1 - 0.15, qz1 - 0.15], [qx1 - 0.15, (qz0 + qz1) / 2]]) K.bx(B.wood, px - 0.12, px + 0.12, QF, 2.9, pz - 0.12, pz + 0.12, 0x6b4a32, 0.6, 'wall');
  K.bx(B.hbrick, qx0 - 0.3, qx0, -0.4, 2.9, qz0, qz1, brick, 0.83, 'wall');
  K.bx(B.wood, qx0 - 0.5, qx1 + 0.5, 2.9, 3.05, qz0 - 0.5, qz1 + 0.5, 0x5a3a24, 0.6, 'ceil');
  { const gab = new THREE.Shape(); gab.moveTo(-(qz1 - qz0) / 2 - 0.6, 0); gab.lineTo((qz1 - qz0) / 2 + 0.6, 0); gab.lineTo(0, 1.6); gab.closePath(); const gg = new THREE.ExtrudeGeometry(gab, { depth: qx1 - qx0 + 1.0, bevelEnabled: false }); K.g(B.tiles, gg, qx0 - 0.5, 3.05, (qz0 + qz1) / 2, 1, 1, 1, 0xa0522d, 0.5, 0, Math.PI / 2, 0); }
  for (let xx = qx0 + 1; xx < qx1; xx += 1.6) K.bx(B.wood, xx - 0.07, xx + 0.07, 2.72, 2.9, qz0, qz1, 0x4a3426, 0.6);
  K.bx(B.hbrick, qx0, qx0 + 1.0, QF, QF + 1.0, -11.0, -7.6, brick, 0.83, 'furn');
  K.bx(B.chrome, qx0 + 0.05, qx0 + 0.95, QF + 1.0, QF + 1.04, -10.9, -7.7, 0x2a2b2d);
  K.bx(B.hbrick, qx0, qx0 + 0.9, QF + 1.0, 4.6, -10.0, -8.6, brick, 0.83, 'furn');
  K.at((qx0 + tx0 - 6) / 2 + 1.2, QF, -11.4, 1, () => FURN.table(K, 3.0, 1.0, 6, 0x6b4a32));
  K.at(qx0 + 0.45, QF, qz0 + 0.6, 1, () => FURN.fridge(K));
  for (let xx = qx0 + 1.5; xx < qx1 - 0.5; xx += 1.2) K.g(B.glow, new THREE.SphereGeometry(0.07, 8, 6), xx, 2.55 + Math.sin(xx) * 0.08, qz1 - 0.3, 1, 1, 1, 0xffe2a8);
  K.g(B.wood, new THREE.BoxGeometry(1.3, 0.07, 1.55), tx0 - 3.0, QF + 0.62, tz1 + 0.15, 1, 1, 1, 0x7a5232, 0.6, -1.15, 0, 0);
  const RQ = { x0: qx0 + 0.4, x1: qx1 - 0.4, z0: qz0 + 0.4, z1: qz1 - 0.4, F: QF, name: 'quincho' }; K.rooms.push(RQ);
  /* pileta con solárium de baldosas, escalera, reposeras y sombrilla */
  const px0 = 20, px1 = 27.5, pz0 = -13.5, pz1 = -3.5, PD = 0.55, PF = -1.15;
  for (const [a0, a1, c0, c1] of [[18, 29.5, -15.5, pz0], [18, 29.5, pz1, -1.5], [18, px0, pz0, pz1], [px1, 29.5, pz0, pz1]]) K.bx(B.tiles, a0, a1, PF - 0.3, PD, c0, c1, 0xe6dfd2, 0.5, 'floor');
  K.bx(B.tiles, px0, px1, PF - 0.3, PF, pz0, pz1, 0x7cc8e6, 0.5, 'floor');
  for (const [a0, a1, c0, c1] of [[px0, px1, pz0, pz0 + 0.02], [px0, px1, pz1 - 0.02, pz1], [px0, px0 + 0.02, pz0, pz1], [px1 - 0.02, px1, pz0, pz1]]) K.bx(B.tiles, a0, a1, PF, PD - 0.08, c0, c1, 0x8ad0ea);
  for (const [a0, a1, c0, c1] of [[px0 - 0.25, px1 + 0.25, pz0 - 0.25, pz0], [px0 - 0.25, px1 + 0.25, pz1, pz1 + 0.25], [px0 - 0.25, px0, pz0, pz1], [px1, px1 + 0.25, pz0, pz1]]) K.bx(B.concrete, a0, a1, PD, PD + 0.05, c0, c1, 0xf2eee6, 0.5);
  for (let k = 0; k < 3; k++) K.bx(B.tiles, px0, px0 + 1.6, PF, PD - 0.45 - k * 0.42, pz1 - 1.2 - k * 0.4, pz1, 0xe6dfd2, 0.5, 'floor');
  for (const dz of [0, 0.6]) { K.bx(B.chrome, px1 - 0.06, px1 - 0.02, PF + 0.4, PD + 0.9, -8.6 + dz, -8.55 + dz, 0xd8dde2); K.g(B.chrome, new THREE.TorusGeometry(0.3, 0.025, 6, 12, Math.PI), px1 + 0.25, PD + 0.85, -8.575 + dz, 1, 1, 1, 0xd8dde2, undefined, 0, Math.PI / 2, 0); }
  K.bx(null, 18, 29.5, PD, PD + 0.05, -15.5, -1.5, 0, 0);
  for (let i = 0; i < 3; i++) K.at(28.6, PD, -12 + i * 2.6, 3, () => { K.bx(null, -1.0, 1.0, 0, 0.45, -0.35, 0.35, 0, 0, 'furn'); K.bx(B.plastic, -1.0, 0.4, 0.3, 0.36, -0.33, 0.33, 0xf4f4f0); K.g(B.plastic, new THREE.BoxGeometry(0.75, 0.06, 0.66), 0.75, 0.55, 0, 1, 1, 1, 0xf4f4f0, undefined, 0, 0, 0.6); for (const sx of [-0.9, 0.3]) K.bx(B.chrome, sx, sx + 0.05, 0, 0.3, -0.3, 0.3, 0xb8bcc2); K.bx(B.paintFlat, -0.95, 0.35, 0.36, 0.4, -0.3, 0.3, i === 1 ? 0x2f6fb0 : 0xe8463c); });
  K.bx(B.chrome, 28.3, 28.36, PD, PD + 2.4, -4.9, -4.84, 0xd8dde2);
  K.g(B.plastic, new THREE.ConeGeometry(1.5, 0.55, 10, 1, true), 28.33, PD + 2.3, -4.87, 1, 1, 1, 0xe8463c);
  pools.push({ ...K.wb(px0, px1, PF, PD, pz0, pz1), level: y + PD - 0.14 });
  holes.push(K.wb(px0, px1, -4, 1, pz0, pz1));
  unders.push(K.wb(px0, px1, -4, 1, pz0, pz1));
  const spots = [...K.spots(RB, 4, 0, 0.4), ...K.spots(RT, 3, 0, 0.3), ...K.spots(RQ, 3, 0, 0.4)];
  return { solids: K.solids, regions: K.regions, spots, holes, unders, pools };
}

/* ---------- lava que sube (modo "El piso es lava") ---------- */
let lavaMesh = null;
export function setLava(on, y = 0) {
  if (!lavaMesh) {
    const m = new THREE.MeshStandardMaterial({ color: 0x1a0a04, roughness: 0.96, metalness: 0, emissive: 0xff5a10, emissiveIntensity: 1, envMapIntensity: 0.08 });
    const U = { uTime: shaderTime, tN: { value: T.water.nmap } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPl = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform sampler2D tN; varying vec3 vWPl;')
        .replace('#include <emissivemap_fragment>', `
float a = texture2D(tN, vWPl.xz * 0.017 + vec2(uTime * 0.010, uTime * 0.006)).r;
float b = texture2D(tN, vWPl.xz * 0.041 - vec2(uTime * 0.016, -uTime * 0.011)).g;
float c = texture2D(tN, vWPl.xz * 0.12 + vec2(uTime * 0.03, uTime * 0.02)).r;
float crack = 1.0 - smoothstep(0.0, 0.05 + 0.05 * c, abs(a - b));
float pool = smoothstep(0.56, 0.66, (a + b) * 0.5 + (c - 0.5) * 0.15);
float hot = clamp(max(crack, pool), 0.0, 1.0);
float pulse = 0.82 + 0.18 * sin(uTime * 1.7 + vWPl.x * 0.07 + vWPl.z * 0.05);
diffuseColor.rgb = mix(vec3(0.018, 0.011, 0.009), vec3(0.22, 0.04, 0.0), hot);
totalEmissiveRadiance = mix(vec3(0.05, 0.006, 0.0), vec3(2.7, 0.52, 0.035), hot * hot) * pulse + vec3(0.42, 0.045, 0.0) * smoothstep(0.0, 0.55, hot);`);
    };
    lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), m); lavaMesh.rotation.x = -Math.PI / 2; lavaMesh.renderOrder = 1; scene.add(lavaMesh);
  }
  lavaMesh.visible = on; lavaMesh.position.y = y;
  if (waterMesh) waterMesh.visible = !on || y < 0;
}

/* ---------- ciudad (modo escondite) ---------- */
export function addRoadRect(B, x0, x1, z0, z1, y, col = 0x34373b) { const A = B.asphalt; (A || B.concrete).add(BOXG, mtx((x0 + x1) / 2, y - 0.25, (z0 + z1) / 2, 0, 0, 0, x1 - x0, 0.56, z1 - z0), A ? new THREE.Color(col).multiplyScalar(1.45).lerp(new THREE.Color(0x56544f), 0.55) : col, A ? 0.11 : 0.5); }
export function addLaneMarks(B, x0, x1, z0, z1, y, alongX) {
  const L = alongX ? x1 - x0 : z1 - z0, n = Math.floor(L / 6);
  for (let i = 0; i < n; i++) { const a = (alongX ? x0 : z0) + (i + 0.5) * L / n; alongX ? B.paintFlat.add(BOXG, mtx(a, y + 0.035, (z0 + z1) / 2, 0, 0, 0, 2.6, 0.01, 0.16), 0xf2e8c8) : B.paintFlat.add(BOXG, mtx((x0 + x1) / 2, y + 0.035, a, 0, 0, 0, 0.16, 0.01, 2.6), 0xf2e8c8); }
}
export function addCrosswalk(B, cx, cz, y, alongX, w = 8) { for (let i = 0; i < 7; i++) { const o = -w / 2 + 0.6 + i * (w - 1.2) / 6; alongX ? B.paintFlat.add(BOXG, mtx(cx, y + 0.035, cz + o, 0, 0, 0, 3, 0.01, 0.55), 0xf4f4f0) : B.paintFlat.add(BOXG, mtx(cx + o, y + 0.035, cz, 0, 0, 0, 0.55, 0.01, 3), 0xf4f4f0); } }
/* local comercial: vidriera, cartel, góndolas y mostrador */
export function addShop(B, x, y, z, w, d, door, tone, kind = 0) {
  const ry = Math.atan2(door.nx, door.nz), W = door.nx ? d : w, D = door.nx ? w : d;
  const K = new Kit(B, x, y, z, ry), t = 0.25, F = 0.2, CH = F + 4.0, ix0 = -W / 2 + t, ix1 = W / 2 - t, iz0 = -D / 2 + t, iz1 = D / 2 - t;
  const ext = { b: B.plaster, c: tone, u: 0.5 }, int = { b: B.plaster, c: 0xd8d4cc, u: 0.5 };
  K.bx(B.concrete, -W / 2 - 0.05, W / 2 + 0.05, -2.5, F, -D / 2 - 0.05, D / 2 + 0.05, 0x8d8a84, 0.5, 'floor');
  K.bx(B.concrete, ix0, ix1, F - 0.01, F + 0.006, iz0, iz1, pick([0xe4e0d8, 0xd8d0c4, 0xc8c8c8]), 0.5);
  const big = (a0, a1) => ({ a0, a1, y0: F + 0.5, y1: F + 3.2, t: 'win' });
  K.wall('x', D / 2 - t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: 1 }, [big(-W / 2 + 0.6, -1.0), { a0: -0.8, a1: 0.8, y0: F, y1: F + 2.6, t: 'door', leaf: 0x2a2d31 }, big(1.0, W / 2 - 0.6)], { trim: 0x2a2d31 });
  K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: -1 }, [{ a0: -0.5, a1: 0.5, y0: F, y1: F + 2.3, t: 'door', leaf: 0x6b4a32 }], { trim: 0xf0ede6 });
  for (const sd of [-1, 1]) K.wall('z', sd * (W / 2 - t / 2), -D / 2 + t, D / 2 - t, -0.4, CH, t, { ext, int, side: sd }, [], { trim: 0xf0ede6 });
  K.bx(B.plaster, -W / 2, W / 2, CH, CH + 0.9, -D / 2, D / 2, tone, 0.5, 'ceil');
  K.bx(B.concrete, -W / 2 - 0.1, W / 2 + 0.1, CH + 0.9, CH + 1.05, -D / 2 - 0.1, D / 2 + 0.1, 0xd9d5cc, 0.5);
  K.bx(B.plaster, ix0, ix1, CH - 0.04, CH, iz0, iz1, 0xc8c4bc, 0.5);
  const aw = pick([0xc0392b, 0x2e86c1, 0x27ae60, 0xf39c12, 0x8e44ad, 0x16a085]);
  for (let i = 0; i < 6; i++) K.bx(B.paintFlat, -W / 2 + i * W / 6, -W / 2 + (i + 1) * W / 6, F + 3.35, F + 3.5, D / 2, D / 2 + 1.4, i % 2 ? 0xf4f0e8 : aw);
  K.bx(B.paintFlat, -W * 0.35, W * 0.35, F + 3.55, F + 4.35, D / 2, D / 2 + 0.12, 0x1d2a3a);
  K.bx(B.paintFlat, -W * 0.3, W * 0.3, F + 3.75, F + 4.15, D / 2 + 0.12, D / 2 + 0.14, GLWc(aw));
  const dOut = K.w(0, F, D / 2 + 2.2), dIn = K.w(0, F, iz1 - 1.2);
  const R = K.room(ix0, ix1, iz0, iz1, F, [dOut, dIn], 'local'); R.lane = false;
  /* góndolas con productos */
  const nG = Math.max(1, Math.floor((W - 3) / 2.4));
  for (let i = 0; i < nG; i++) {
    const gx = -W / 2 + 1.6 + i * (W - 3.2) / Math.max(1, nG - 1 || 1);
    if (Math.abs(gx) < 1.2) continue;
    K.at(gx, F, (iz0 + iz1) / 2 - 0.6, 0, () => {
      const L = Math.min(D - 4.5, 4.5);
      K.bx(null, -0.45, 0.45, 0, 1.7, -L / 2, L / 2, 0, 0, 'furn');
      K.bx(B.paintFlat, -0.06, 0.06, 0, 1.7, -L / 2, L / 2, 0xe8e8e4);
      for (let k = 0; k < 4; k++) { const yy = 0.15 + k * 0.42; K.bx(B.paintFlat, -0.45, 0.45, yy, yy + 0.03, -L / 2, L / 2, 0xd8d8d4); for (let q = 0; q < Math.floor(L / 0.3); q++) for (const sx of [-1, 1]) K.bx(B.paintFlat, sx * 0.3 - 0.1, sx * 0.3 + 0.1, yy + 0.03, yy + 0.03 + 0.18 + rng() * 0.12, -L / 2 + q * 0.3 + 0.03, -L / 2 + q * 0.3 + 0.25, pick([0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0xffffff, 0xe67e22, 0x9b59b6])); }
    });
  }
  K.at(ix1 - 1.4, F, iz1 - 1.6, 3, () => { K.bx(null, -1.1, 1.1, 0, 1.05, -0.45, 0.45, 0, 0, 'furn'); K.bx(B.wood, -1.1, 1.1, 0, 1.0, -0.45, 0.45, 0x6b4a32, 0.6); K.bx(B.concrete, -1.15, 1.15, 1.0, 1.05, -0.5, 0.5, 0xe8e4dc, 0.5); K.bx(B.plastic, -0.2, 0.2, 1.05, 1.3, -0.15, 0.15, 0x2a2d31); });
  K.at(ix0 + 0.4, F, iz0 + 0.5, 0, () => FURN.fridge(K)); K.at(ix0 + 1.2, F, iz0 + 0.5, 0, () => FURN.fridge(K));
  return { solids: K.solids, regions: K.regions, spots: K.spots(R, 3, 0, 0.45), foot: K.wb(-W / 2, W / 2, 0, 1, -D / 2, D / 2 + 1.4) };
}
/* depósito: nave grande con pilas de cajones (ideal para esconderse) */
export function addWarehouse(B, x, y, z, w, d, door) {
  const ry = Math.atan2(door.nx, door.nz), W = door.nx ? d : w, D = door.nx ? w : d;
  const K = new Kit(B, x, y, z, ry), t = 0.3, F = 0.2, CH = F + 8, ix0 = -W / 2 + t, ix1 = W / 2 - t, iz0 = -D / 2 + t, iz1 = D / 2 - t;
  const ext = { b: B.concrete, c: 0x9aa0a6, u: 0.5 }, int = { b: B.concrete, c: 0x8a8e92, u: 0.5 };
  K.bx(B.concrete, -W / 2 - 0.05, W / 2 + 0.05, -2.5, F, -D / 2 - 0.05, D / 2 + 0.05, 0x7a7a76, 0.5, 'floor');
  K.wall('x', D / 2 - t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: 1 }, [{ a0: -3.2, a1: 3.2, y0: F, y1: F + 5.2, t: 'gap' }, { a0: W / 2 - 3, a1: W / 2 - 1.8, y0: F, y1: F + 2.3, t: 'door', leaf: 0x2f5a7a }], { trim: 0xf2c230 });
  K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: -1 }, [{ a0: -0.6, a1: 0.6, y0: F, y1: F + 2.3, t: 'door', leaf: 0x2f5a7a }], { trim: 0xf2c230 });
  for (const sd of [-1, 1]) K.wall('z', sd * (W / 2 - t / 2), -D / 2 + t, D / 2 - t, -0.4, CH, t, { ext, int, side: sd }, [-D / 4, D / 4].map((a) => ({ a0: a - 1.5, a1: a + 1.5, y0: F + 5.2, y1: F + 6.6, t: 'win' })), { trim: 0xf0ede6 });
  K.bx(B.chrome, -W / 2 - 0.3, W / 2 + 0.3, CH, CH + 0.4, -D / 2 - 0.3, D / 2 + 0.3, 0x8a9096, 0, 'ceil');
  for (let i = 0; i < 6; i++) K.bx(B.paintFlat, -3.2 + i * 1.07, -3.2 + i * 1.07 + 0.535, F + 5.2, F + 5.5, D / 2, D / 2 + 0.05, i % 2 ? 0x1a1a1a : 0xf2c230);
  const R = K.room(ix0, ix1, iz0, iz1, F, [K.w(0, F, D / 2 + 3), K.w(0, F, iz1 - 2)], 'depósito'); R.lane = false;
  /* pilas de cajones y estanterías */
  const crate = (cx, cz, lv, s2 = 1.2) => K.at(cx, F + lv * s2, cz, 0, () => { K.bx(null, -s2 / 2, s2 / 2, 0, s2, -s2 / 2, s2 / 2, 0, 0, 'furn'); K.bx(B.wood, -s2 / 2, s2 / 2, 0, s2, -s2 / 2, s2 / 2, pick([0xb08a5a, 0xa07a4a, 0xc09a6a]), 0.6); K.bx(B.wood, -s2 / 2 - 0.01, s2 / 2 + 0.01, s2 * 0.45, s2 * 0.55, -s2 / 2 - 0.01, s2 / 2 + 0.01, 0x7a5a3a, 0.6); });
  for (let gx = ix0 + 2; gx < ix1 - 2; gx += 4.5) for (let gz = iz0 + 2; gz < iz1 - 5; gz += 4.2) {
    if (Math.abs(gx) < 3.6 && gz > iz1 - 9) continue;
    if (rng() < 0.3) continue;
    const n = 1 + Math.floor(rng() * 3);
    for (let lv = 0; lv < n; lv++) crate(gx + (rng() - 0.5) * 0.6, gz + (rng() - 0.5) * 0.6, lv);
    if (rng() < 0.6) crate(gx + 1.25, gz, 0);
  }
  for (const sx of [-1, 1]) K.at(sx * (ix1 - 0.6), F, 0, sx > 0 ? 3 : 1, () => { K.bx(null, -D * 0.3, D * 0.3, 0, 3.6, -0.5, 0.5, 0, 0, 'furn'); for (let k = 0; k < 4; k++) K.bx(B.chrome, -D * 0.3, D * 0.3, k * 1.15, k * 1.15 + 0.06, -0.5, 0.5, 0x3a6ea5); for (const px of [-D * 0.3, 0, D * 0.3]) K.bx(B.chrome, px - 0.05, px + 0.05, 0, 3.6, -0.5, 0.5, 0xf2a030); for (let q = 0; q < 8; q++) K.bx(B.wood, -D * 0.28 + q * D * 0.075, -D * 0.28 + q * D * 0.075 + 0.6, 1.2, 1.7, -0.4, 0.4, 0xb08a5a, 0.6); });
  return { solids: K.solids, regions: K.regions, spots: K.spots(R, 8, 0, 0.35), foot: K.wb(-W / 2, W / 2, 0, 1, -D / 2, D / 2) };
}
/* edificio de departamentos (macizo, con terraza transitable) */
export function addTower(B, x, y, z, w, d, h, tone) {
  /* edificio de la ciudad: planta baja con hall abierto (se puede entrar) y el resto cerrado */
  const K = new Kit(B, x, y, z, 0), t = 0.3, F = 0.15, LH = F + 4.2, ix0 = -w / 2 + t, ix1 = w / 2 - t, iz0 = -d / 2 + t, iz1 = d / 2 - t;
  const ext = { b: B.plaster, c: tone, u: 0.5 }, int = { b: B.plaster, c: 0xe8e3da, u: 0.5 };
  K.bx(B.concrete, -w / 2 - 0.15, w / 2 + 0.15, -1, F, -d / 2 - 0.15, d / 2 + 0.15, 0x8d8a84, 0.5, 'floor');
  K.bx(B.concrete, ix0, ix1, F - 0.01, F + 0.006, iz0, iz1, pick([0xe0dcd2, 0xcfc8bb, 0xd8d8d4]), 0.5);
  const win = (a0, a1) => ({ a0, a1, y0: F + 0.45, y1: F + 3.4, t: 'win' });
  K.wall('x', d / 2 - t / 2, -w / 2, w / 2, -0.4, LH, t, { ext, int, side: 1 }, [win(-w / 2 + 0.7, -1.5), { a0: -1.2, a1: 1.2, y0: F, y1: F + 2.8, t: 'door', leaf: 0x2a2d31 }, win(1.5, w / 2 - 0.7)], { trim: 0x2a2d31 });
  K.wall('x', -d / 2 + t / 2, -w / 2, w / 2, -0.4, LH, t, { ext, int, side: -1 }, [{ a0: w / 2 - 2.2, a1: w / 2 - 1.2, y0: F, y1: F + 2.3, t: 'door', leaf: 0x6b4a32 }], { trim: 0xf0ede6 });
  for (const sd of [-1, 1]) K.wall('z', sd * (w / 2 - t / 2), -d / 2 + t, d / 2 - t, -0.4, LH, t, { ext, int, side: sd }, [win(-d / 2 + 2, -1), win(1, d / 2 - 2)], { trim: 0xf0ede6 });
  K.bx(B.plaster, -w / 2, w / 2, LH, h, -d / 2, d / 2, tone, 0.5, 'wall');
  K.bx(B.plaster, ix0, ix1, LH - 0.05, LH, iz0, iz1, 0xf2efe8, 0.5);
  K.bx(B.concrete, -w / 2 - 0.15, w / 2 + 0.15, LH, LH + 0.35, -d / 2 - 0.15, d / 2 + 0.15, 0x8d8a84, 0.5);
  K.bx(B.concrete, -w / 2 - 0.2, w / 2 + 0.2, h, h + 0.3, -d / 2 - 0.2, d / 2 + 0.2, 0xd9d5cc, 0.5, 'ceil');
  for (const [x0, x1, z0, z1] of [[-w / 2, w / 2, d / 2 - 0.2, d / 2], [-w / 2, w / 2, -d / 2, -d / 2 + 0.2], [w / 2 - 0.2, w / 2, -d / 2, d / 2], [-w / 2, -w / 2 + 0.2, -d / 2, d / 2]]) K.bx(B.plaster, x0, x1, h + 0.3, h + 1.2, z0, z1, tone, 0.5);
  const floors = Math.max(0, Math.floor((h - LH - 1.6) / 3.1)), tr = 0xf0ede6;
  for (const [ax, c, side, L] of [['x', d / 2, 1, w], ['x', -d / 2, -1, w], ['z', -w / 2, -1, d], ['z', w / 2, 1, d]]) {
    const n = Math.max(1, Math.floor(L / 3.2));
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const a = -L / 2 + (i + 0.5) * L / n; K.fakeWin(ax, c, side, a, LH + 1.3 + f * 3.1, 1.3, 1.5, tr, null); }
  }
  /* marquesina */
  K.bx(B.paintFlat, -2.2, 2.2, F + 3.0, F + 3.15, d / 2, d / 2 + 1.3, 0x2a2d31);
  /* hall: recepción, ascensores, sillones y plantas */
  const R = K.room(ix0, ix1, iz0, iz1, F, [K.w(0, F, d / 2 + 2.2), K.w(0, F, iz1 - 1.2)], 'edificio'); R.lane = false;
  K.at(0, F, iz0 + 2.4, 0, () => { K.bx(null, -1.7, 1.7, 0, 1.1, -0.45, 0.45, 0, 0, 'furn'); K.bx(B.wood, -1.7, 1.7, 0, 1.05, -0.45, 0.45, 0x5a3a24, 0.6); K.bx(B.concrete, -1.75, 1.75, 1.05, 1.1, -0.5, 0.5, 0xe8e4dc, 0.5); });
  for (const ex of [-w / 4, w / 4]) { K.bx(B.chrome, ex - 0.75, ex + 0.75, F, F + 2.5, iz0, iz0 + 0.06, 0x9aa0a6); K.bx(B.paintFlat, ex - 0.02, ex + 0.02, F, F + 2.5, iz0 + 0.06, iz0 + 0.07, 0x2a2d31); K.bx(B.paintFlat, ex - 0.25, ex + 0.25, F + 2.65, F + 2.85, iz0, iz0 + 0.04, GLWc(0x46f2e2)); }
  K.at(ix0 + 1.0, F, 0, 1, () => FURN.sofa(K, Math.min(2.6, d * 0.2), 0x3c4a5e));
  K.at(ix1 - 1.0, F, 0, 3, () => FURN.sofa(K, Math.min(2.6, d * 0.2), 0x5a3a2a));
  for (const [px, pz] of [[ix0 + 0.6, iz1 - 0.6], [ix1 - 0.6, iz1 - 0.6], [ix0 + 0.6, iz0 + 0.6], [ix1 - 0.6, iz0 + 0.6]]) K.at(px, F, pz, 0, () => FURN.plant(K, 1.2));
  const tx = (rng() - 0.5) * (w - 4), tz = (rng() - 0.5) * (d - 4);
  K.g(B.chrome, new THREE.CylinderGeometry(1.1, 1.1, 2.4, 16), tx, h + 1.5, tz, 1, 1, 1, 0x9aa0a6);
  for (let i = 0; i < 3; i++) K.bx(B.plastic, -w / 2 + 1 + i * 1.6, -w / 2 + 2.2 + i * 1.6, h + 0.3, h + 1.1, d / 2 - 2.2, d / 2 - 1.2, 0xd8d8d4);
  return { solids: K.solids, regions: K.regions, spots: K.spots(R, 3, 0, 0.45), foot: K.wb(-w / 2, w / 2, 0, 1, -d / 2, d / 2 + 1.3), top: y + h + 0.3 };
}
/* carteles de calle: un atlas con los nombres y placas de dos caras */
let signTex = null, signKey = '';
export function makeStreetSigns(names, list) {
  const R = names.length, key = names.join('|');
  if (signKey !== key) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64 * R;
    const x = cv.getContext('2d');
    names.forEach((n, i) => {
      const y0 = i * 64;
      x.fillStyle = '#1f4f8f'; x.fillRect(0, y0, 512, 64);
      x.strokeStyle = '#f2f4f6'; x.lineWidth = 5; x.strokeRect(6, y0 + 6, 500, 52);
      x.fillStyle = '#f7f8fa'; x.font = '700 34px Nunito, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(n.toUpperCase(), 256, y0 + 34, 470);
    });
    if (signTex) signTex.dispose();
    signTex = new THREE.CanvasTexture(cv); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = ANISO; signKey = key;
  }
  const n = list.length, pos = new Float32Array(n * 12 * 3), uv = new Float32Array(n * 12 * 2), nor = new Float32Array(n * 12 * 3);
  const Wp = 1.45, Hp = 0.24, v = new THREE.Vector3(), nv = new THREE.Vector3();
  list.forEach((sg, k) => {
    const v0 = 1 - (sg.row + 1) / R, v1 = 1 - sg.row / R, c = Math.cos(sg.ry), sn = Math.sin(sg.ry);
    const quad = (side) => {
      const zz = side * 0.012, uA = side > 0 ? 0 : 1, uB = side > 0 ? 1 : 0;
      const pts = [[-Wp / 2, -Hp / 2, uA, v0], [Wp / 2, -Hp / 2, uB, v0], [Wp / 2, Hp / 2, uB, v1], [-Wp / 2, -Hp / 2, uA, v0], [Wp / 2, Hp / 2, uB, v1], [-Wp / 2, Hp / 2, uA, v1]];
      if (side < 0) pts.reverse();
      return pts.map(([lx, ly, uu, vv]) => [lx, ly, zz, uu, vv]);
    };
    const verts = [...quad(1), ...quad(-1)];
    verts.forEach(([lx, ly, lz, uu, vv], i) => {
      v.set(lx * c + lz * sn, ly, -lx * sn + lz * c).add(new THREE.Vector3(sg.x, sg.y, sg.z));
      nv.set(sn, 0, c).multiplyScalar(i < 6 ? 1 : -1);
      const o = (k * 12 + i); pos.set([v.x, v.y, v.z], o * 3); nor.set([nv.x, nv.y, nv.z], o * 3); uv.set([uu, vv], o * 2);
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45, metalness: 0.25 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
/* semáforo: poste, brazo y dos cajas de luces; una luz encendida por cara */
export function addTrafficLight(B, x, y, z, ryA, litA, litB) {
  const pole = 0x2a2d31, LAMP = [0xff3b2f, 0xffc21a, 0x2fe06a], OFF = [0x3a1412, 0x3a2e0e, 0x0e2a16];
  B.chrome.add(CYL, mtx(x, y + 1.9, z, 0, 0, 0, 0.09, 3.8, 0.09), pole);
  B.chrome.add(CYL, mtx(x, y + 0.08, z, 0, 0, 0, 0.16, 0.16, 0.16), pole);
  const head = (ry, lit, h0) => {
    const cx = x + Math.sin(ry) * 0.25, cz = z + Math.cos(ry) * 0.25;
    B.chrome.add(BOXG, mtx(cx, y + h0, cz, 0, ry, 0, 0.36, 1.0, 0.26), pole);
    B.chrome.add(BOXG, mtx(x + Math.sin(ry) * 0.13, y + h0, z + Math.cos(ry) * 0.13, 0, ry, 0, 0.12, 0.14, 0.18), pole);
    for (let i = 0; i < 3; i++) {
      const ly = y + h0 + 0.3 - i * 0.3, fx = cx + Math.sin(ry) * 0.135, fz = cz + Math.cos(ry) * 0.135;
      (i === lit ? B.glow : B.paintFlat).add(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), mtx(fx, ly, fz, Math.PI / 2, ry, 0), i === lit ? LAMP[i] : OFF[i]);
      B.chrome.add(BOXG, mtx(fx + Math.sin(ry) * 0.06, ly + 0.11, fz + Math.cos(ry) * 0.06, 0, ry, 0, 0.26, 0.03, 0.12), pole);
    }
  };
  head(ryA, litA, 3.3); head(ryA + Math.PI / 2, litB, 2.6);
}
export function addManhole(B, x, y, z) {
  B.chrome.add(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 24), mtx(x, y, z), 0x3c3b38);
  B.paintFlat.add(new THREE.TorusGeometry(0.4, 0.025, 4, 24), mtx(x, y + 0.016, z, Math.PI / 2), 0x2a2a28);
  for (let i = -2; i <= 2; i++) B.paintFlat.add(BOXG, mtx(x + i * 0.13, y + 0.017, z, 0, 0, 0, 0.04, 0.008, 0.6 - Math.abs(i) * 0.1), 0x2e2d2a);
}
export function addDrain(B, x, y, z, ry) {
  B.chrome.add(BOXG, mtx(x, y, z, 0, ry, 0, 0.95, 0.03, 0.38), 0x2e2f30);
  for (let i = -3; i <= 3; i++) B.paintFlat.add(BOXG, mtx(x + Math.cos(ry) * i * 0.12, y + 0.016, z - Math.sin(ry) * i * 0.12, 0, ry, 0, 0.05, 0.006, 0.3), 0x121314);
}
export function addBench(B, x, y, z, ry) { B.wood.add(BOXG, mtx(x, y + 0.45, z, 0, ry, 0, 1.8, 0.06, 0.45), 0x8a5a32, 0.6); B.wood.add(BOXG, mtx(x - Math.sin(ry) * 0.2, y + 0.75, z - Math.cos(ry) * 0.2, -0.2, ry, 0, 1.8, 0.4, 0.05), 0x8a5a32, 0.6); for (const s2 of [-0.8, 0.8]) B.chrome.add(BOXG, mtx(x + Math.cos(ry) * s2, y + 0.22, z - Math.sin(ry) * s2, 0, ry, 0, 0.06, 0.45, 0.45), 0x2a2d31); }
export function addDumpster(B, x, y, z, ry) { B.carPaint.add(BOXG, mtx(x, y + 0.65, z, 0, ry, 0, 1.9, 1.3, 1.1), pick([0x2f6a3a, 0x2f4a6a, 0x5a5f64])); B.rubber.add(BOXG, mtx(x, y + 1.33, z, 0.08, ry, 0, 1.95, 0.06, 1.15)); }
export function addPlayground(B, x, y, z) {
  B.carPaint.add(BOXG, mtx(x, y + 1.0, z, -0.5, 0, 0, 0.8, 0.06, 3.2), 0xe74c3c);
  B.chrome.add(BOXG, mtx(x, y + 1.0, z - 1.8, 0, 0, 0, 1.0, 2.0, 1.0), 0x3498db);
  for (const sx of [-1, 1]) B.chrome.add(CYL, mtx(x + 4 + sx * 1.6, y + 1.2, z, 0, 0, 0, 0.06, 2.4, 0.06), 0xf1c40f);
  B.chrome.add(CYL, mtx(x + 4, y + 2.4, z, 0, 0, Math.PI / 2, 0.06, 3.2, 0.06), 0xf1c40f);
  for (const sx of [-0.7, 0.7]) B.rubber.add(BOXG, mtx(x + 4 + sx, y + 0.55, z, 0, 0, 0, 0.5, 0.05, 0.25));
}
export function addBusStop(B, x, y, z, ry) { B.glass.add(BOXG, mtx(x, y + 1.25, z, 0, ry, 0, 3.2, 2.3, 0.05)); B.chrome.add(BOXG, mtx(x, y + 2.45, z, 0, ry, 0, 3.4, 0.08, 1.3), 0x2a2d31); for (const s2 of [-1.6, 1.6]) B.chrome.add(BOXG, mtx(x + Math.cos(ry) * s2, y + 1.2, z - Math.sin(ry) * s2, 0, ry, 0, 0.08, 2.4, 0.08), 0x2a2d31); B.paintFlat.add(BOXG, mtx(x + Math.cos(ry) * 1.2, y + 1.5, z - Math.sin(ry) * 1.2, 0, ry, 0, 0.9, 1.6, 0.06), 0x2e86c1); }
export function addPole(B, x, y, z, rot) {
  const H = 8.2, ca = Math.cos(rot), sa = Math.sin(rot);
  B.wood.add(new THREE.CylinderGeometry(0.11, 0.16, H, 8), mtx(x, y + H / 2 - 0.3, z), 0x7a6650, 0.6);
  B.wood.add(BOXG, mtx(x, y + H - 0.8, z, 0, rot, 0, 1.9, 0.12, 0.12), 0x6a5844, 0.6);
  const tops = [-0.85, 0, 0.85].map((o) => new THREE.Vector3(x + ca * o, y + H - 0.7 + (o === 0 ? 0.25 : 0), z - sa * o));
  for (const t of tops) B.plastic.add(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 8), mtx(t.x, t.y - 0.08, t.z), 0xe8e4dc);
  return tops;
}
export function addWire(B, a, b) {
  const mid = a.clone().lerp(b, 0.5); mid.y -= a.distanceTo(b) * 0.035;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  B.wire.add(new THREE.TubeGeometry(curve, 10, 0.018, 3, false), null);
}
export function addLamp(B, x, y, z, rot) {
  const H = 6, ca = Math.sin(rot), sa = Math.cos(rot);
  B.chrome.add(new THREE.CylinderGeometry(0.06, 0.1, H, 10), mtx(x, y + H / 2, z));
  B.chrome.add(BOXG, mtx(x + ca * 0.6, y + H - 0.05, z + sa * 0.6, 0, rot, 0, 0.08, 0.08, 1.2));
  B.paintFlat.add(BOXG, mtx(x + ca * 1.15, y + H - 0.12, z + sa * 1.15, 0, rot, 0, 0.32, 0.14, 0.55), 0x3a3d40);
  B.plastic.add(BOXG, mtx(x + ca * 1.15, y + H - 0.21, z + sa * 1.15, 0, rot, 0, 0.26, 0.04, 0.45), 0xfff4d0);
  if (B.winGlow) { B.winGlow.add(BOXG, mtx(x + ca * 1.15, y + H - 0.215, z + sa * 1.15, 0, rot, 0, 0.27, 0.045, 0.46), 0xffe6b0); B.lpool.add(new THREE.PlaneGeometry(9, 9), mtx(x + ca * 1.4, y + 0.06, z + sa * 1.4, -Math.PI / 2, 0, 0), 0xffd8a0); }
}
/* islas lejanas en el horizonte */
let horizonMats = [];
function makeHorizon() {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.12, 1.34), fog: false });
  const mat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.12, 1.3, 1.55), fog: false });
  horizonMats = [[mat, mat.color.clone()], [mat2, mat2.color.clone()]];
  const spots = [[25, 2500, 300, 80], [70, 3000, 460, 120], [130, 2300, 220, 55], [190, 3200, 560, 150], [250, 2700, 340, 95], [305, 2400, 260, 70], [340, 3300, 420, 130]];
  for (const [deg, dist, R, H] of spots) {
    const g = new THREE.SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 0.55 + 0.6 * fbm2(x * 2 + deg, z * 2) + 0.35 * Math.sin(Math.atan2(z, x) * 3 + deg); p.setY(i, y * k); }
    g.computeVertexNormals();
    const a = THREE.MathUtils.degToRad(deg), m = new THREE.Mesh(g, dist > 2800 ? mat2 : mat);
    m.scale.set(R, H * 0.75, R * 0.6); m.position.set(Math.cos(a) * dist, -H * 0.12, Math.sin(a) * dist); m.rotation.y = a;
    m.layers.set(1); scene.add(m);
  }
}
const pick = (a) => a[Math.floor(rng() * a.length)];
const CAR_SHAPE = (() => {
  const s = new THREE.Shape(); const pts = [[-2.15, 0.32], [-2.18, 0.82], [-1.9, 0.96], [-1.22, 1.0], [-0.86, 1.44], [0.42, 1.48], [1.05, 1.0], [2.0, 0.9], [2.2, 0.68], [2.16, 0.32]];
  s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.closePath(); return s;
})();
const CAR_GEO = (() => { const g = new THREE.ExtrudeGeometry(CAR_SHAPE, { depth: 1.64, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -0.82); return g; })();
export function addCar(B, x, y, z, rotY, colorHex) {
  const base = mtx(x, y, z, 0, rotY), M4 = (lx, ly, lz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => mtx(lx, ly, lz, rx, ry, rz, sx, sy, sz).premultiply(base);
  const R = [];
  R.push(B.carPaint.add(CAR_GEO, base, colorHex));
  const side = new THREE.Shape(); [[-1.12, 1.03], [-0.83, 1.39], [0.4, 1.42], [0.96, 1.03]].forEach((p, i) => (i ? side.lineTo(p[0], p[1]) : side.moveTo(p[0], p[1])));
  const sg = new THREE.ShapeGeometry(side);
  R.push(B.glass.add(sg, M4(0, 0, 0.895)));
  R.push(B.glass.add(sg, M4(0, 0, -0.895, 0, 0, 0, 1, 1, -1)));
  const ws = (ax, ay, bx, by, out) => { const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax), nx = -Math.sin(ang), ny = Math.cos(ang); R.push(B.glass.add(BOXG, M4((ax + bx) / 2 + nx * out, (ay + by) / 2 + ny * out, 0, 0, 0, ang, len * 0.86, 0.03, 1.5))); };
  ws(1.05, 1.0, 0.42, 1.48, -0.075); ws(-1.22, 1.0, -0.86, 1.44, 0.075);
  for (const wx of [-1.35, 1.35]) for (const wz of [-0.84, 0.84]) {
    R.push(B.rubber.add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), M4(wx, 0.34, wz, Math.PI / 2)));
    R.push(B.chrome.add(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 12), M4(wx, 0.34, wz, Math.PI / 2)));
  }
  for (const bx of [-2.22, 2.24]) R.push(B.chrome.add(BOXG, M4(bx, 0.45, 0, 0, 0, 0, 0.1, 0.18, 1.7)));
  for (const lz of [-0.58, 0.58]) { R.push(B.plastic.add(BOXG, M4(2.22, 0.72, lz, 0, 0, 0, 0.06, 0.12, 0.34), 0xfffbe8)); R.push(B.plastic.add(BOXG, M4(-2.2, 0.76, lz, 0, 0, 0, 0.06, 0.12, 0.3), 0xc81818)); }
  return R;
}

/* ---------- personajes articulados ---------- */
const CAP = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 12);
const SPH = (r) => new THREE.SphereGeometry(r, 16, 12);
function makeMannequin(pal, holo = false) {
  const mat = holo ? M.holo : M.char;
  const mesh = (list, parent) => { const m = new THREE.Mesh(mergeColored(list), mat); m.castShadow = !holo; m.receiveShadow = !holo; parent.add(m); return m; };
  const G = () => new THREE.Group();
  const root = G(), body = G(), hips = G(); root.add(body); body.add(hips); hips.position.y = 0.95;
  mesh([[CAP(0.145, 0.16), mtx(0, 0.02, 0, 0, 0, Math.PI / 2, 1, 1, 0.85), pal.pants], [new THREE.CylinderGeometry(0.175, 0.175, 0.07, 16), mtx(0, 0.1, 0, 0, 0, 0, 1, 1, 0.8), 0x2a2724], [BOXG, mtx(0, 0.1, 0.14, 0, 0, 0, 0.07, 0.06, 0.02), 0x9c8a5a]], hips);
  const spine = G(); spine.position.y = 0.08; hips.add(spine);
  mesh([
    [CAP(0.175, 0.28), mtx(0, 0.24, 0, 0, 0, 0, 1.22, 1, 0.8), pal.top],
    [CAP(0.185, 0.2), mtx(0, 0.25, 0.005, 0, 0, 0, 1.18, 1, 0.9), pal.vest],
    [BOXG, mtx(-0.07, 0.25, 0.15, 0, 0, 0, 0.09, 0.12, 0.05), pal.vest], [BOXG, mtx(0.07, 0.25, 0.15, 0, 0, 0, 0.09, 0.12, 0.05), pal.vest],
    [BOXG, mtx(0, 0.27, -0.2, 0, 0, 0, 0.32, 0.4, 0.16), pal.pack], [BOXG, mtx(0, 0.5, -0.2, 0, 0, 0, 0.3, 0.06, 0.15), pal.vest],
    [new THREE.CylinderGeometry(0.075, 0.09, 0.08, 12), mtx(0, 0.47, 0), pal.top],
  ], spine);
  const neck = G(); neck.position.y = 0.5; spine.add(neck);
  mesh([
    [new THREE.CylinderGeometry(0.052, 0.058, 0.1, 10), mtx(0, 0.04, 0), pal.skin],
    [SPH(0.112), mtx(0, 0.175, 0.005, 0, 0, 0, 0.94, 1.1, 1.04), pal.skin],
    [BOXG, mtx(0, 0.165, 0.112, 0.2, 0, 0, 0.025, 0.045, 0.03), pal.skin],
    [SPH(0.025), mtx(0.105, 0.17, 0, 0, 0, 0, 0.6, 1, 1), pal.skin], [SPH(0.025), mtx(-0.105, 0.17, 0, 0, 0, 0, 0.6, 1, 1), pal.skin],
    [new THREE.SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mtx(0, 0.19, -0.005, -0.12, 0, 0, 1, 0.95, 1.08), pal.helmet],
    [new THREE.TorusGeometry(0.122, 0.012, 6, 20), mtx(0, 0.205, -0.01, Math.PI / 2 - 0.12, 0, 0, 1, 1.08, 1), pal.helmetRim],
  ], neck);
  if (!holo) { const v = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.16, 4, 8), M.visor); v.position.set(0, 0.2, 0.1); v.rotation.z = Math.PI / 2; v.scale.set(1, 1, 0.8); neck.add(v); }
  const arm = (sx) => {
    const sh = G(); sh.position.set(sx * 0.235, 0.42, 0); spine.add(sh);
    mesh([[SPH(0.082), mtx(0, -0.01, 0), pal.vest], [CAP(0.066, 0.2), mtx(0, -0.15, 0), pal.top], [SPH(0.06), mtx(0, -0.29, 0), pal.top]], sh);
    const el = G(); el.position.y = -0.29; sh.add(el);
    mesh([[CAP(0.057, 0.18), mtx(0, -0.12, 0), pal.top], [SPH(0.056), mtx(0, -0.27, 0.01, 0, 0, 0, 0.9, 1.1, 1.15), pal.gloves]], el);
    return [sh, el];
  };
  const [shR, elR] = arm(-1), [shL, elL] = arm(1);
  const leg = (sx) => {
    const th = G(); th.position.set(sx * 0.1, -0.02, 0); hips.add(th);
    mesh([[CAP(0.092, 0.3), mtx(0, -0.21, 0), pal.pants], [BOXG, mtx(sx * 0.085, -0.22, 0, 0, 0, 0, 0.04, 0.13, 0.11), pal.vest], [SPH(0.075), mtx(0, -0.44, 0), pal.pants]], th);
    const kn = G(); kn.position.y = -0.44; th.add(kn);
    mesh([[CAP(0.074, 0.3), mtx(0, -0.2, 0), pal.pants], [SPH(0.068), mtx(0, 0.0, 0.045, 0, 0, 0, 1, 0.9, 0.7), pal.vest], [CAP(0.065, 0.16), mtx(0, -0.42, 0.04, Math.PI / 2, 0, 0, 1, 1, 0.9), pal.boots], [BOXG, mtx(0, -0.48, 0.045, 0, 0, 0, 0.13, 0.035, 0.3), 0x1a1816]], kn);
    return [th, kn];
  };
  const [thR, knR] = leg(-1), [thL, knL] = leg(1);
  const gunMount = G(); gunMount.position.set(-0.13, 0.3, 0.3); spine.add(gunMount);
  const gun = new THREE.Mesh(undefined, holo ? M.holo : M.weapon); gun.castShadow = !holo; gun.visible = false; gunMount.add(gun);
  const toolMount = G(); toolMount.position.set(0, -0.27, 0.02); elR.add(toolMount);
  const tool = new THREE.Mesh(itemGeo({ kind: 'p' }), holo ? M.holo : M.weapon); tool.rotation.x = Math.PI / 2; tool.castShadow = !holo; toolMount.add(tool);
  const glider = G(); glider.position.y = 2.55; glider.visible = false; root.add(glider);
  { const g = new THREE.SphereGeometry(2.3, 24, 8, 0, Math.PI * 2, 0, 0.75); g.scale(1, 0.5, 0.75); const m = new THREE.Mesh(mergeColored([[g, null, pal.glider]]), M.fabricBalloon); m.castShadow = true; glider.add(m);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(CYL, M.chrome); l.scale.set(0.008, 1.6, 0.008); l.position.set(sx * 0.9, -0.55, sz * 0.5); l.rotation.z = sx * 0.6; glider.add(l); } }
  return { root, body, hips, spine, neck, shL, elL, shR, elR, thL, knL, thR, knR, gunMount, gun, tool, glider, gunKey: '' };
}
function setHeldMannequin(H, item) {
  const key = item && item.kind === 'w' ? item.type + item.rar : isDevice(item) ? 'd:' + item.type : '';
  H.gun.visible = !!key; H.tool.visible = !item;
  if (key && H.gunKey !== key) { H.gun.geometry = isDevice(item) ? deviceGeo(item.type) : itemGeo(item); H.gunKey = key; }
}
/* pose procedural: caminar, correr, apuntar, picar, caer, planear, morir */
function poseMannequin(H, s) {
  const ph = s.phase, k = clamp(s.speed / 7, 0, 1.5);
  const sw = Math.sin(ph), cw = Math.cos(ph);
  H.body.rotation.set(0, 0, 0); H.body.position.y = 0;
  H.hips.position.y = 0.95 - Math.abs(cw) * 0.035 * k;
  H.spine.rotation.set(0.06 * k, 0, 0); H.neck.rotation.set(0, 0, 0);
  H.thL.rotation.set(-sw * 0.62 * k, 0, 0); H.thR.rotation.set(sw * 0.62 * k, 0, 0);
  H.knL.rotation.set((0.1 + Math.max(0, -cw) * 0.95) * k, 0, 0); H.knR.rotation.set((0.1 + Math.max(0, cw) * 0.95) * k, 0, 0);
  H.shL.rotation.set(sw * 0.5 * k, 0, 0.1); H.shR.rotation.set(-sw * 0.5 * k, 0, -0.1);
  H.elL.rotation.set(-0.25 - k * 0.3, 0, 0); H.elR.rotation.set(-0.25 - k * 0.3, 0, 0);
  H.gunMount.rotation.set(0, 0, 0);
  if (s.idle) { const b = Math.sin(s.t * 1.8) * 0.015; H.spine.rotation.x += b; H.shL.rotation.x -= b; H.shR.rotation.x -= b; }
  if (s.state === 'fall') {
    H.body.rotation.x = 1.25; H.body.position.y = 0.6;
    H.shL.rotation.set(-0.2, 0, 1.3); H.shR.rotation.set(-0.2, 0, -1.3); H.elL.rotation.set(-0.5, 0, 0); H.elR.rotation.set(-0.5, 0, 0);
    H.thL.rotation.set(0.1, 0, 0.25); H.thR.rotation.set(0.1, 0, -0.25); H.knL.rotation.set(0.6, 0, 0); H.knR.rotation.set(0.6, 0, 0);
    H.neck.rotation.x = -0.6; return;
  }
  if (s.state === 'glide') {
    H.shL.rotation.set(-2.95, 0, 0.15); H.shR.rotation.set(-2.95, 0, -0.15); H.elL.rotation.set(-0.2, 0, 0); H.elR.rotation.set(-0.2, 0, 0);
    const d = Math.sin(s.t * 2) * 0.1; H.thL.rotation.set(-0.2 + d, 0, 0); H.thR.rotation.set(-0.1 - d, 0, 0); H.knL.rotation.set(0.4, 0, 0); H.knR.rotation.set(0.5, 0, 0); return;
  }
  if (s.dead > 0) {
    const d = s.dead;
    H.body.rotation.x = -d * 1.5; H.body.position.y = d * 0.05;
    H.shL.rotation.set(-d * 0.6, 0, d * 1.1); H.shR.rotation.set(-d * 0.4, 0, -d * 1.2); H.knL.rotation.x = 0.4 * d; H.knR.rotation.x = 0.8 * d; H.neck.rotation.x = 0.3 * d; return;
  }
  const aim = s.aim || 0;
  if (s.armed) {
    H.spine.rotation.x = 0.06 * k - aim * 0.55; H.neck.rotation.x = -aim * 0.35;
    H.gunMount.rotation.x = -aim * 0.15;
    H.shR.rotation.set(-1.32 - aim * 0.2, 0, 0.32); H.elR.rotation.set(-0.62, 0, 0);
    H.shL.rotation.set(-1.28 - aim * 0.2, 0, -0.62); H.elL.rotation.set(-0.95, 0, 0);
    if (s.reload > 0) { const r = Math.sin(s.reload * Math.PI); H.shL.rotation.set(-0.6 - r * 0.4, 0, -0.3); H.elL.rotation.set(-1.4, 0, 0); }
    if (s.recoil > 0) { H.shR.rotation.x += s.recoil * 0.25; H.shL.rotation.x += s.recoil * 0.2; H.spine.rotation.x -= s.recoil * 0.05; }
  } else if (s.using) {
    H.shL.rotation.set(-0.95, 0, -0.35); H.shR.rotation.set(-0.95, 0, 0.35); H.elL.rotation.set(-0.9, 0, 0); H.elR.rotation.set(-0.9, 0, 0);
  } else if (s.tool) {
    const w = s.swing;
    H.shR.rotation.set(-0.35 - w * 2.2, 0, 0.12); H.elR.rotation.set(-0.5 + w * 0.3, 0, 0);
    if (w > 0) H.spine.rotation.y = -w * 0.25;
  }
}

/* ---------- personajes realistas: modelos con esqueleto y animaciones capturadas ---------- */
const HUM = { ready: false };
export const humansReady = () => HUM.ready;
const tintCache = new Map();
function tinted(mat, hex) {
  if (!hex || hex === 0xffffff) return mat;
  const k = mat.uuid + ':' + hex; let m = tintCache.get(k);
  if (!m) { m = mat.clone(); m.color.multiply(new THREE.Color(hex)); tintCache.set(k, m); }
  return m;
}
async function loadHumans() {
  const L = new GLTFLoader();
  const unpack = async (path) => {
    const b64 = (await import(path)).default, bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return L.parseAsync(u.buffer, '');
  };
  const [s, m, xb] = await Promise.all([unpack('./models/soldier.js'), unpack('./models/michelle.js'), unpack('./models/xbot.js')]);
  const prepM = (g, rough) => g.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const mm = o.material; mm.envMapIntensity = 0.85; if (rough !== undefined && !mm.roughnessMap) mm.roughness = rough;
    for (const t of [mm.map, mm.normalMap]) if (t) t.anisotropy = ANISO;
  });
  prepM(s, 0.62); prepM(m); prepM(xb);
  const clipS = (n) => s.animations.find((a) => a.name === n);
  /* quitar el desplazamiento horizontal de la cadera (las animaciones quedan en el lugar) */
  for (const n of ['Idle', 'Walk', 'Run']) {
    const c = clipS(n), tr = c.tracks.find((t) => /Hips\.position$/.test(t.name));
    if (tr) { const v = tr.values, x0 = v[0], y0 = v[1]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 1] = y0; } }
  }
  const skin = (o) => { let k = null; o.traverse((c) => { if (c.isSkinnedMesh && !k) k = c; }); return k; };
  const sBones = new Set(); s.scene.traverse((o) => { if (o.isBone) sBones.add(o.name); });
  const names = {}; m.scene.traverse((o) => { if (o.isBone && sBones.has(o.name)) names[o.name] = o.name; });
  const rt = (n) => {
    const tgt = SU.clone(m.scene), src = SU.clone(s.scene);
    const c = SU.retargetClip(skin(tgt), skin(src), clipS(n), { hip: 'mixamorigHips', names, useFirstFramePosition: true });
    c.tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion'));
    for (const t of c.tracks) t.name = t.name.replace(/^\.bones\[(.+)\]/, '$1');
    c.name = n; return c;
  };
  HUM.s = { scene: s.scene, h: 1.83, clips: { idle: clipS('Idle'), walk: clipS('Walk'), run: clipS('Run') } };
  HUM.m = { scene: m.scene, h: 1.66, clips: { idle: rt('Idle'), walk: rt('Walk'), run: rt('Run') } };
  const clipX = (n) => { const c = xb.animations.find((a) => a.name === n).clone(); const tr = c.tracks.find((t) => /Hips\.position$/.test(t.name)); if (tr) { const v = tr.values, x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } } return c; };
  HUM.x = { scene: xb.scene, h: 1.8, clips: { idle: clipX('idle'), walk: clipX('walk'), run: clipX('run') } };
  HUM.ready = true;
}
/* sombra de contacto: un disco suave bajo los pies */
let BLOB_M = null; const BLOB_G = new THREE.PlaneGeometry(1.25, 1.25); BLOB_G.rotateX(-Math.PI / 2);
function blobMat() {
  if (BLOB_M) return BLOB_M;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(0,0,0,0.62)'); g.addColorStop(0.55, 'rgba(0,0,0,0.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  BLOB_M = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: false });
  return BLOB_M;
}
/* ---------- avatares: colores y accesorios ---------- */
const accMats = new Map();
const accMat = (hex, glow = false) => { const k = hex + (glow ? 'g' : ''); let m = accMats.get(k); if (!m) { m = glow ? new THREE.MeshBasicMaterial({ color: hex, toneMapped: false }) : new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45, metalness: 0.35 }); accMats.set(k, m); } return m; };
export const ACCESSORIES = ['gorra', 'casco', 'corona', 'orejas', 'halo', 'cuernos', 'antenas', 'sombrero', 'vincha', 'auriculares', 'cresta', 'gafas', 'bandana', 'chef', 'beanie', 'capucha', 'visor', 'galera', 'conico', 'piloto', 'flor', 'tiara'];
function makeAccessory(type, col, col2) {
  const g = new THREE.Group(), A = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, c = col, glow = false) => { const m = new THREE.Mesh(geo, accMat(c, glow)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); m.castShadow = true; g.add(m); };
  const SPH = (r) => new THREE.SphereGeometry(r, 18, 12), CYLG = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), TOR = (R, r) => new THREE.TorusGeometry(R, r, 8, 28);
  if (type === 'gorra') { A(new THREE.SphereGeometry(0.115, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.12, 0, 0, 0, 0, 1, 0.85, 1.05); A(new THREE.BoxGeometry(0.17, 0.012, 0.12), 0, 0.125, 0.11, 0.15, 0, 0, 1, 1, 1, col2); }
  else if (type === 'casco') { A(new THREE.SphereGeometry(0.145, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 0.07, 0); A(new THREE.BoxGeometry(0.2, 0.06, 0.03), 0, 0.09, 0.13, 0.15, 0, 0, 1, 1, 1, col2); }
  else if (type === 'corona') { A(CYLG(0.1, 0.09, 0.06, 20), 0, 0.2, 0, 0, 0, 0, 1, 1, 1, 0xe0b040); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; A(new THREE.ConeGeometry(0.022, 0.07, 6), Math.cos(a) * 0.09, 0.26, Math.sin(a) * 0.09, 0, 0, 0, 1, 1, 1, 0xe0b040); A(SPH(0.014), Math.cos(a) * 0.098, 0.2, Math.sin(a) * 0.098, 0, 0, 0, 1, 1, 1, col); } }
  else if (type === 'orejas') { for (const sx of [-1, 1]) { A(new THREE.ConeGeometry(0.045, 0.13, 10), sx * 0.07, 0.24, -0.01, 0, 0, -sx * 0.35); A(new THREE.ConeGeometry(0.025, 0.08, 8), sx * 0.069, 0.235, 0.012, 0, 0, -sx * 0.35, 1, 1, 0.5, col2); } }
  else if (type === 'halo') { A(TOR(0.12, 0.014), 0, 0.31, 0, Math.PI / 2, 0, 0, 1, 1, 1, col, true); }
  else if (type === 'cuernos') { for (const sx of [-1, 1]) { A(new THREE.ConeGeometry(0.03, 0.16, 10), sx * 0.08, 0.22, 0.02, 0.3, 0, -sx * 0.6, 1, 1, 1, col2); } }
  else if (type === 'antenas') { for (const sx of [-1, 1]) { A(CYLG(0.006, 0.006, 0.16, 6), sx * 0.05, 0.27, 0, 0, 0, -sx * 0.25, 1, 1, 1, 0x2a2d31); A(SPH(0.025), sx * 0.07, 0.35, 0, 0, 0, 0, 1, 1, 1, col, true); } }
  else if (type === 'sombrero') { A(CYLG(0.09, 0.095, 0.17, 20), 0, 0.27, 0); A(CYLG(0.165, 0.165, 0.012, 24), 0, 0.185, 0); A(CYLG(0.096, 0.096, 0.03, 20), 0, 0.205, 0, 0, 0, 0, 1, 1, 1, col2); }
  else if (type === 'vincha') { A(TOR(0.108, 0.016), 0, 0.12, 0.005, Math.PI / 2 - 0.15, 0, 0); A(new THREE.BoxGeometry(0.05, 0.05, 0.02), 0, 0.14, 0.11, 0, 0, 0.78, 1, 1, 1, col2); }
  else if (type === 'auriculares') { A(new THREE.TorusGeometry(0.125, 0.014, 8, 24, Math.PI), 0, 0.1, 0, 0, Math.PI / 2, 0); for (const sx of [-1, 1]) A(CYLG(0.045, 0.045, 0.035, 16), sx * 0.125, 0.09, 0, 0, 0, Math.PI / 2, 1, 1, 1, col2); }
  else if (type === 'cresta') { for (let i = 0; i < 6; i++) A(new THREE.BoxGeometry(0.025, 0.08 + (i % 2) * 0.03, 0.04), 0, 0.22, 0.09 - i * 0.04, 0, 0, 0); }
  else if (type === 'gafas') { for (const sx of [-1, 1]) A(TOR(0.032, 0.007), sx * 0.04, 0.075, 0.11, 0, 0, 0, 1, 1, 1, 0x1a1a1a); A(new THREE.BoxGeometry(0.05, 0.02, 0.005), 0, 0.075, 0.115, 0, 0, 0, 1, 1, 1, col); for (const sx of [-1, 1]) A(new THREE.BoxGeometry(0.06, 0.05, 0.004), sx * 0.04, 0.075, 0.112, 0, 0, 0, 1, 1, 1, col2); }
  else if (type === 'bandana') { A(new THREE.SphereGeometry(0.118, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.1, 0, 0, 0, 0, 1, 0.75, 1.04); A(new THREE.ConeGeometry(0.04, 0.1, 8), 0, 0.12, -0.12, -1.2, 0, 0, 1, 1, 0.5); for (let i = 0; i < 4; i++) A(SPH(0.012), Math.cos(i * 1.6) * 0.1, 0.15, Math.sin(i * 1.6) * 0.1, 0, 0, 0, 1, 1, 1, col2); }
  else if (type === 'chef') { A(CYLG(0.1, 0.1, 0.05, 20), 0, 0.19, 0, 0, 0, 0, 1, 1, 1, 0xf6f6f2); for (const [x, z] of [[0, 0], [0.06, 0.03], [-0.06, 0.03], [0, -0.06]]) A(SPH(0.075), x, 0.27, z, 0, 0, 0, 1, 0.8, 1, 0xffffff); }
  else if (type === 'beanie') { A(new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.1, 0, 0, 0, 0, 1, 1.05, 1.04); A(TOR(0.118, 0.02), 0, 0.1, 0, Math.PI / 2, 0, 0, 1, 1, 1, col2); A(SPH(0.04), 0, 0.235, 0, 0, 0, 0, 1, 1, 1, col2); }
  else if (type === 'capucha') { A(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 0.07, -0.025, -0.25, 0, 0, 1, 1.05, 1.1); A(new THREE.ConeGeometry(0.06, 0.16, 10), 0, 0.12, -0.15, -2.0, 0, 0); }
  else if (type === 'visor') { A(new THREE.SphereGeometry(0.128, 20, 10, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.32, Math.PI * 0.26), 0, 0.075, 0.005, 0, 0, 0, 1, 1, 1, col, true); A(TOR(0.122, 0.012), 0, 0.075, 0, Math.PI / 2, 0, 0, 1, 1, 1, col2); }
  else if (type === 'galera') { A(CYLG(0.085, 0.09, 0.22, 20), 0, 0.29, 0, 0, 0, 0, 1, 1, 1, 0x1a1a1e); A(CYLG(0.15, 0.15, 0.012, 24), 0, 0.185, 0, 0, 0, 0, 1, 1, 1, 0x1a1a1e); A(CYLG(0.092, 0.092, 0.035, 20), 0, 0.21, 0, 0, 0, 0, 1, 1, 1, col); }
  else if (type === 'conico') { A(new THREE.ConeGeometry(0.12, 0.34, 18), 0, 0.33, -0.02, -0.18, 0, 0); A(CYLG(0.17, 0.17, 0.012, 24), 0, 0.17, 0, 0, 0, 0, 1, 1, 1, col2); A(SPH(0.022), 0, 0.5, -0.06, 0, 0, 0, 1, 1, 1, col2, true); }
  else if (type === 'piloto') { A(new THREE.SphereGeometry(0.125, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.1, 0, 0, 0, 0, 1, 0.9, 1.05, 0x6a4a2a); for (const sx of [-1, 1]) { A(new THREE.BoxGeometry(0.05, 0.1, 0.03), sx * 0.11, 0.05, 0, 0, 0, sx * 0.15, 1, 1, 1, 0x6a4a2a); A(TOR(0.03, 0.008), sx * 0.04, 0.17, 0.1, -0.5, 0, 0, 1, 1, 1, col2); } }
  else if (type === 'flor') { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; A(SPH(0.035), 0.08 + Math.cos(a) * 0.04, 0.2, 0.04 + Math.sin(a) * 0.04, 0, 0, 0, 1, 0.5, 1); } A(SPH(0.03), 0.08, 0.205, 0.04, 0, 0, 0, 1, 1, 1, col2); }
  else if (type === 'tiara') { A(TOR(0.1, 0.008), 0, 0.17, 0.01, Math.PI / 2 - 0.25, 0, 0, 1, 1, 1, 0xe0e4ea); for (let i = -2; i <= 2; i++) A(new THREE.OctahedronGeometry(0.02 + (i === 0 ? 0.012 : 0), 0), i * 0.035, 0.205 - Math.abs(i) * 0.012, 0.09, 0, 0, 0, 1, 1.4, 1, col, i === 0); }
  return g;
}
/* ---------- ropa de las skins: capas, alas, colas... pegadas a los huesos ---------- */
const FIT_BODY = { s: { back: 0.17, front: 0.16, hip: 0.19, w: 1.12 }, m: { back: 0.12, front: 0.12, hip: 0.15, w: 0.92 }, x: { back: 0.14, front: 0.13, hip: 0.16, w: 1 } };
let fitMat = null, fitMatDS = null;
function makeOutfit(H, pal, bodyK) {
  if (!fitMat) { fitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 }); fitMatDS = fitMat.clone(); fitMatDS.side = THREE.DoubleSide; }
  const F = FIT_BODY[bodyK] || FIT_BODY.x, b = H.bones, out = [];
  const hipsB = H.model.getObjectByName('mixamorigHips');
  /* si la pose de reposo mira para atrás (Michelle), la giramos 180° para armar la ropa */
  { const P0 = (o) => new THREE.Vector3().setFromMatrixPosition(H.BW0(o)), h0 = P0(hipsB);
    const T = P0(b.lArm).x < h0.x ? new THREE.Matrix4().makeTranslation(h0.x, 0, h0.z).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeTranslation(-h0.x, 0, -h0.z)) : new THREE.Matrix4();
    H.BW = (bone) => T.clone().multiply(H.BW0(bone)); }
  const W = (o) => new THREE.Vector3().setFromMatrixPosition(H.BW(o));
  const hp = W(hipsB), sp = W(b.spine2), nk = W(b.neck), la = W(b.lArm), ra = W(b.rArm);
  const p1 = pal.primary ?? 0x888888, p2 = pal.secondary ?? 0x333333, ac = pal.accent ?? 0xffd23f;
  const glow = (h, k = 1.6) => { const c = new THREE.Color(h); return new THREE.Color(1 + c.r * k, 1 + c.g * k, 1 + c.b * k); };
  const lists = new Map();
  const put = (bone, geo, m, col, ds = false) => { const key = bone.uuid + (ds ? 'd' : ''); if (!lists.has(key)) lists.set(key, { bone, ds, P: [] }); lists.get(key).P.push([geo, m, col]); };
  const shW = Math.abs(la.x - ra.x) * 0.5;
  for (const f of pal.fit) {
    if (f === 'capa') { const top = nk.y - 0.04, bot = hp.y - 0.32, h = top - bot; put(b.spine2, new THREE.CylinderGeometry(F.back + 0.05, F.back + 0.2, h, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), mtx(sp.x, (top + bot) / 2, sp.z + 0.03, 0, 0, 0, F.w * 1.05, 1, 1), p2, true); put(b.spine2, new THREE.TorusGeometry(0.09 * F.w, 0.02, 6, 16, Math.PI), mtx(sp.x, top + 0.01, sp.z, -Math.PI / 2, 0, 0, 1.2, 1, 1), ac); }
    else if (f === 'mochila') { const y = sp.y - 0.06, z = sp.z - F.back - 0.09; put(b.spine2, new THREE.BoxGeometry(0.3 * F.w, 0.36, 0.16), mtx(sp.x, y, z), p2); put(b.spine2, new THREE.BoxGeometry(0.31 * F.w, 0.12, 0.17), mtx(sp.x, y + 0.13, z + 0.005), ac); put(b.spine2, new THREE.BoxGeometry(0.2 * F.w, 0.12, 0.05), mtx(sp.x, y - 0.08, z - 0.09), p1); for (const sx of [-1, 1]) put(b.spine2, new THREE.BoxGeometry(0.04, 0.42, 0.05), mtx(sp.x + sx * 0.1 * F.w, y + 0.05, sp.z + F.front * 0.2, 0.25, 0, 0), p2); }
    else if (f === 'alas') { const y = sp.y + 0.12, z = sp.z - F.back - 0.04, col = (pal.rainbow || pal.metal) ? glow(ac, 1.1) : ac; for (const sx of [-1, 1]) { put(b.spine2, new THREE.SphereGeometry(0.3, 14, 10), mtx(sp.x + sx * 0.3, y + 0.12, z - 0.03, 0, sx * 0.35, sx * -0.55, 1.15, 0.5, 0.05), col); put(b.spine2, new THREE.SphereGeometry(0.2, 12, 8), mtx(sp.x + sx * 0.24, y - 0.16, z - 0.02, 0, sx * 0.3, sx * 0.6, 1.1, 0.5, 0.05), p2); } }
    else if (f === 'jetpack') { const y = sp.y - 0.06, z = sp.z - F.back - 0.1; for (const sx of [-1, 1]) { put(b.spine2, new THREE.CylinderGeometry(0.075, 0.075, 0.36, 14), mtx(sp.x + sx * 0.085, y, z), 0xc9ced4); put(b.spine2, new THREE.ConeGeometry(0.07, 0.1, 14), mtx(sp.x + sx * 0.085, y + 0.22, z), p2); put(b.spine2, new THREE.CylinderGeometry(0.05, 0.065, 0.06, 12), mtx(sp.x + sx * 0.085, y - 0.21, z), 0x2a2d31); put(b.spine2, new THREE.ConeGeometry(0.045, 0.12, 10), mtx(sp.x + sx * 0.085, y - 0.3, z, Math.PI), glow(0xff9a2a, 1.4)); } put(b.spine2, new THREE.BoxGeometry(0.1, 0.22, 0.08), mtx(sp.x, y, z + 0.02), ac); }
    else if (f === 'aleta') put(b.spine2, new THREE.ConeGeometry(0.16, 0.34, 4), mtx(sp.x, sp.y + 0.02, sp.z - F.back - 0.05, -1.05, Math.PI / 4, 0, 1, 1, 0.22), p1);
    else if (f === 'pinchos') { for (let i = 0; i < 5; i++) { const t = i / 4, y = lerp(nk.y - 0.05, hp.y + 0.05, t), z = lerp(sp.z, hp.z, t) - F.back - 0.02 + t * 0.02; put(i < 3 ? b.spine2 : hipsB, new THREE.ConeGeometry(0.045 - t * 0.012, 0.13 - t * 0.03, 8), mtx(sp.x, y, z, -1.6, 0, 0), ac); } }
    else if (f === 'bufanda') { put(b.spine2, new THREE.TorusGeometry(0.1 * F.w, 0.04, 8, 18), mtx(nk.x, nk.y - 0.04, nk.z + 0.01, Math.PI / 2 + 0.12, 0, 0, 1, 1.15, 1), ac); put(b.spine2, new THREE.BoxGeometry(0.075, 0.26, 0.03), mtx(nk.x + 0.06, nk.y - 0.2, nk.z + F.front * 0.9, 0.12, 0, 0.12), ac); put(b.spine2, new THREE.BoxGeometry(0.075, 0.02, 0.032), mtx(nk.x + 0.07, nk.y - 0.28, nk.z + F.front * 0.92, 0.12, 0, 0.12), p2); }
    else if (f === 'corbata') { const y = nk.y - 0.07, z = nk.z + F.front * 0.75; for (const sx of [-1, 1]) put(b.spine2, new THREE.ConeGeometry(0.04, 0.08, 4), mtx(nk.x + sx * 0.04, y, z, 0, 0, sx * Math.PI / 2, 1, 1, 0.5), ac); put(b.spine2, new THREE.SphereGeometry(0.02, 8, 6), mtx(nk.x, y, z + 0.01), p2); }
    else if (f === 'cinturon') { put(hipsB, new THREE.CylinderGeometry(F.hip, F.hip, 0.06, 20, 1, true), mtx(hp.x, hp.y + 0.06, hp.z, 0, 0, 0, F.w * 0.95, 1, 0.85), p2, true); put(hipsB, new THREE.BoxGeometry(0.07, 0.06, 0.02), mtx(hp.x, hp.y + 0.06, hp.z + F.hip * 0.86), glow(ac, 0.4)); }
    else if (f === 'falda') put(hipsB, new THREE.CylinderGeometry(F.hip * 0.98, F.hip * 1.55, 0.26, 18, 1, true), mtx(hp.x, hp.y - 0.06, hp.z, 0, 0, 0, F.w * 0.95, 1, 0.9), p2, true);
    else if (f === 'hombreras') { for (const [B, P, sx] of [[b.lArm, la, 1], [b.rArm, ra, -1]]) { put(B, new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mtx(P.x + sx * 0.03, P.y + 0.04, P.z, 0, 0, -sx * 0.5, 1.2, 0.8, 1.1), p2); put(B, new THREE.TorusGeometry(0.083, 0.01, 6, 16), mtx(P.x + sx * 0.03, P.y + 0.04, P.z, Math.PI / 2, -sx * 0.5, 0, 1.2, 1.1, 1), ac); } }
    else if (f === 'pechera') { put(b.spine2, new THREE.SphereGeometry(0.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(sp.x, sp.y - 0.02, sp.z + F.front - 0.1, Math.PI / 2, 0, 0, 0.95 * F.w, 0.55, 1.05), p2); put(b.spine2, new THREE.CircleGeometry(0.05, 16), mtx(sp.x, sp.y + 0.01, sp.z + F.front + 0.012), glow(ac, 0.8)); }
    else if (f === 'guantes') { for (const B of [b.lHand, b.rHand]) { const P = W(B); put(B, new THREE.SphereGeometry(0.058, 12, 8), mtx(P.x, P.y, P.z, 0, 0, 0, 1.1, 0.9, 1.25), p2); put(B, new THREE.CylinderGeometry(0.052, 0.06, 0.06, 12), mtx(P.x + (P.x > hp.x ? -0.06 : 0.06), P.y, P.z, 0, 0, Math.PI / 2), ac); } }
    else if (f === 'botitas') { for (const B of [b.lFoot, b.rFoot]) { const P = W(B); put(B, new THREE.CylinderGeometry(0.07, 0.065, 0.16, 12), mtx(P.x, P.y + 0.02, P.z), p2); put(B, new THREE.TorusGeometry(0.068, 0.014, 6, 16), mtx(P.x, P.y + 0.1, P.z, Math.PI / 2), ac); } }
    else if (f === 'cola') { put(hipsB, new THREE.CylinderGeometry(0.03, 0.07, 0.42, 10), mtx(hp.x, hp.y - 0.1, hp.z - F.hip - 0.15, -1.0, 0, 0), p1); put(hipsB, new THREE.SphereGeometry(0.055, 10, 8), mtx(hp.x, hp.y - 0.02, hp.z - F.hip - 0.33), ac); }
  }
  for (const L of lists.values()) {
    const inv = H.BW(L.bone).invert();
    const geo = mergeColored(L.P.map(([g, m, c]) => [g, m.clone().premultiply(inv), c]));
    const mesh = new THREE.Mesh(geo, L.ds ? fitMatDS : fitMat); mesh.castShadow = true; L.bone.add(mesh); out.push(mesh);
  }
  /* aura y orbes: en el cuerpo (no rotan con la cadera) */
  if (pal.fit.includes('aura') || pal.fit.includes('orbes')) {
    const P = [];
    if (pal.fit.includes('aura')) { P.push([new THREE.TorusGeometry(0.55, 0.018, 6, 40), mtx(0, 0.06, 0, Math.PI / 2), glow(ac, 2.2)]); P.push([new THREE.TorusGeometry(0.42, 0.01, 6, 36), mtx(0, 0.08, 0, Math.PI / 2), glow(p1, 1.6)]); }
    if (P.length) { const fx = new THREE.Mesh(mergeColored(P), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false })); H.body.add(fx); out.push(fx); H.auraM = fx; }
    if (pal.fit.includes('orbes')) {
      const og = new THREE.Group(); og.position.y = 1.2 * H.k;
      const om = new THREE.Mesh(mergeColored([0, 1, 2].map((i) => [new THREE.SphereGeometry(0.05, 10, 8), mtx(Math.cos(i * 2.094) * 0.55, Math.sin(i * 2.4) * 0.15, Math.sin(i * 2.094) * 0.55), glow(i === 1 ? p1 : ac, 2)])), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
      og.add(om); H.body.add(og); out.push(og); H.orbG = og;
    }
  }
  return out;
}
const mixHex = (hex, k) => new THREE.Color(1, 1, 1).lerp(new THREE.Color(hex), k).getHex();
const bodyMats = new Map();
const PAT_FN = {
  rayas: 'step(0.5, fract(pp.y * 6.0))',
  zigzag: 'step(0.5, fract(pp.y * 5.0 + abs(fract(pp.x * 4.0 + pp.z * 4.0) - 0.5) * 0.9))',
  puntos: 'step(length(fract(pp * 7.0) - 0.5), 0.24)',
  cuadros: 'mod(floor(pp.x * 6.0) + floor(pp.y * 6.0) + floor(pp.z * 6.0), 2.0)',
  camuflaje: 'step(0.52, 0.5 * sin(pp.x * 9.0 + sin(pp.y * 7.0) * 2.0) * cos(pp.z * 8.0 + pp.y * 5.0) + 0.5 * sin(pp.y * 11.0 + pp.x * 3.0))',
  degrade: 'smoothstep(0.55, 1.45, pp.y)',
};
const PAT_TOP = { s: 1.42, m: 1.3, x: 1.48 };
function avatarMaterial(body, mat, pal) {
  const name = mat.name || '';
  let hex = 0xffffff;
  if (body === 'x') hex = /Joint/i.test(name) ? pal.secondary : pal.primary;
  else if (body === 's') hex = /visor/i.test(name) ? mixHex(pal.secondary, 0.8) : mixHex(pal.primary, 0.85);
  else hex = mixHex(pal.primary, 0.5);
  const pat = pal.pat && PAT_FN[pal.pat] && !/Joint|visor/i.test(name) ? pal.pat : '';
  const patCol = pat === 'degrade' ? pal.accent ?? 0xffffff : pal.secondary ?? 0x333333;
  const k = mat.uuid + ':' + hex + ':' + pat + ':' + (pat ? patCol : '') + ':' + (pal.metal ? 1 : 0); let m = bodyMats.get(k);
  if (!m) {
    m = mat.clone(); if (body === 'x') m.color.setHex(hex); else m.color.multiply(new THREE.Color(hex));
    if (pal.metal && body === 'x') { m.metalness = 0.85; m.roughness = 0.25; }
    if (pal.metal || pat) {
      const glint = new THREE.Color(pal.accent ?? 0xffffff), pc = new THREE.Color(patCol), tex = body !== 'x';
      const ppExpr = body === 's' ? 'vec3(position.x, position.z, -position.y) * 0.01' : 'position';
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = shaderTime; sh.uniforms.uGlint = { value: glint }; sh.uniforms.uPatCol = { value: pc };
        let vs = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShY;\nvarying vec3 vPat;');
        vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat = ' + ppExpr + ';');
        vs = vs.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvShY = (modelMatrix * vec4(transformed, 1.0)).y + (modelMatrix * vec4(transformed, 1.0)).x * 0.35;');
        sh.vertexShader = vs;
        let fs = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uGlint; uniform vec3 uPatCol; varying float vShY; varying vec3 vPat;');
        if (pat) fs = fs.replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 pp = vPat; float msk = ${PAT_FN[pat]}; msk *= step(0.12, pp.y) * (1.0 - step(${PAT_TOP[body].toFixed(2)}, pp.y));
  vec3 tgt = ${tex ? 'uPatCol * (0.35 + 1.4 * dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)))' : 'uPatCol'};
  diffuseColor.rgb = mix(diffuseColor.rgb, tgt, msk * 0.85); }`);
        if (pal.metal) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat shine = pow(max(0.0, sin(vShY * 2.4 - uTime * 2.6)), 28.0);\ntotalEmissiveRadiance += uGlint * shine * 0.9;');
        sh.fragmentShader = fs;
      };
      m.customProgramCacheKey = () => 'avatar-' + body + '-' + pat + '-' + (pal.metal ? 'm' : '');
    }
    bodyMats.set(k, m);
  }
  return m;
}
/* invisibilidad: cambia todos los materiales del cuerpo por el holograma */
export function setHolo(H, on) {
  if (!H.real || H.holoOn === on) return; H.holoOn = on;
  H.model.traverse((o) => { if (o.isMesh) { if (on) { o.userData.mat0 = o.material; o.material = M.cloak; } else if (o.userData.mat0) o.material = o.userData.mat0; o.castShadow = !on; } });
  if (H.accG) H.accG.visible = !on;
  if (H.fit) for (const f of H.fit) f.visible = !on;
}
/* disfraz: el personaje se convierte en un objeto del lugar */
const PROPS = ['mesa', 'silla', 'planta', 'lampara', 'sillon', 'heladera', 'tele', 'caja', 'barril', 'tacho', 'cono'];
export const PROP_NAMES = { mesa: 'una mesa', silla: 'una silla', planta: 'una planta', lampara: 'una lámpara', sillon: 'un sillón', heladera: 'una heladera', tele: 'una tele', caja: 'una caja', barril: 'un barril', tacho: 'un tacho', cono: 'un cono' };
let propMat = null;
export function setProp(H, kind) {
  if (H.propKind === kind) return; H.propKind = kind;
  if (H.prop) { H.root.remove(H.prop); H.prop = null; }
  H.body.visible = !kind;
  if (!kind) return;
  const g = new THREE.Group(), add = (geo, mat, y, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true; g.add(m); };
  if (kind === 'barril') { add(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 20), M.carPaint.clone(), 0.55); g.children[0].material.color.setHex(0x2f6a9a); add(new THREE.TorusGeometry(0.42, 0.025, 6, 24), M.chrome, 0.3); g.children[1].rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(0.42, 0.025, 6, 24), M.chrome, 0.8); g.children[2].rotation.x = Math.PI / 2; }
  else if (kind === 'caja') add(new THREE.BoxGeometry(1, 0.9, 1), M.wood, 0.45);
  else if (kind === 'planta') { add(new THREE.CylinderGeometry(0.3, 0.22, 0.5, 14), M.concrete, 0.25); add(new THREE.SphereGeometry(0.55, 12, 10), M.leavesSolid || M.wood, 0.95, 1, 1.2, 1); }
  else if (kind === 'tacho') { add(new THREE.CylinderGeometry(0.35, 0.3, 0.95, 16), M.chrome, 0.48); add(new THREE.CylinderGeometry(0.37, 0.37, 0.06, 16), M.rubber, 0.98); }
  else if (['mesa', 'silla', 'lampara', 'sillon', 'heladera', 'tele'].includes(kind)) {
    if (!propMat) propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 });
    const P = [], bx = (x0, x1, y0, y1, z0, z1, c) => P.push([BOXG, mtx((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0), c]);
    const wood = 0x8a5a36, dark = 0x3a2a20;
    if (kind === 'mesa') { bx(-0.8, 0.8, 0.72, 0.8, -0.5, 0.5, wood); for (const [x, z] of [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]]) bx(x - 0.05, x + 0.05, 0, 0.72, z - 0.05, z + 0.05, dark); P.push([new THREE.CylinderGeometry(0.07, 0.06, 0.18, 12), mtx(0.2, 0.89, 0), 0xd8e8f0]); }
    else if (kind === 'silla') { bx(-0.25, 0.25, 0.45, 0.5, -0.25, 0.25, wood); bx(-0.25, 0.25, 0.5, 1.05, -0.25, -0.2, wood); for (const [x, z] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]]) bx(x - 0.03, x + 0.03, 0, 0.45, z - 0.03, z + 0.03, dark); }
    else if (kind === 'lampara') { P.push([new THREE.CylinderGeometry(0.2, 0.22, 0.04, 16), mtx(0, 0.02, 0), 0x2a2d31]); P.push([new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8), mtx(0, 0.72, 0), 0x2a2d31]); P.push([new THREE.CylinderGeometry(0.16, 0.26, 0.32, 16, 1, true), mtx(0, 1.5, 0), 0xf2e6c8]); P.push([new THREE.SphereGeometry(0.07, 10, 8), mtx(0, 1.42, 0), new THREE.Color(3, 2.6, 1.8)]); }
    else if (kind === 'sillon') { const c = 0x6a7a9a; bx(-0.5, 0.5, 0.15, 0.5, -0.45, 0.45, c); bx(-0.5, 0.5, 0.5, 1.05, -0.45, -0.25, c); for (const sx of [-1, 1]) bx(sx * 0.5 - 0.12, sx * 0.5 + 0.12, 0.15, 0.72, -0.45, 0.45, c); bx(-0.45, 0.45, 0, 0.15, -0.42, 0.42, dark); }
    else if (kind === 'heladera') { bx(-0.38, 0.38, 0, 1.75, -0.35, 0.35, 0xf2f2ee); bx(-0.37, 0.37, 1.12, 1.14, 0.34, 0.36, 0xb8bcc0); for (const y of [0.55, 1.4]) bx(0.26, 0.3, y - 0.15, y + 0.15, 0.36, 0.4, 0xc9ced4); }
    else if (kind === 'tele') { bx(-0.55, 0.55, 0, 0.5, -0.25, 0.25, wood); bx(-0.6, 0.6, 0.55, 1.25, -0.05, 0.03, 0x111214); bx(-0.56, 0.56, 0.59, 1.21, 0.03, 0.035, 0x2a3a5a); bx(-0.05, 0.05, 0.5, 0.56, -0.05, 0.05, 0x2a2d31); }
    const m = new THREE.Mesh(mergeColored(P), propMat); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  else add(new THREE.ConeGeometry(0.28, 0.8, 16), M.carPaint, 0.4);
  H.root.add(g); H.prop = g;
}
export const PROP_KINDS = PROPS;
function makeGlider(pal) {
  const glider = new THREE.Group(); glider.position.y = 2.55; glider.visible = false;
  const g = new THREE.SphereGeometry(2.3, 24, 8, 0, Math.PI * 2, 0, 0.75); g.scale(1, 0.5, 0.75);
  const m = new THREE.Mesh(mergeColored([[g, null, pal.glider]]), M.fabricBalloon); m.castShadow = true; glider.add(m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(CYL, M.chrome); l.scale.set(0.008, 1.6, 0.008); l.position.set(sx * 0.9, -0.55, sz * 0.5); l.rotation.z = sx * 0.6; glider.add(l); }
  return glider;
}
export function makeHumanoid(pal, holo = false) {
  if (!HUM.ready) return makeMannequin(pal, holo);
  const bodyK = pal.body || (pal.female ? 'm' : 's');
  const src = bodyK === 'm' ? HUM.m : bodyK === 'x' ? HUM.x : HUM.s;
  const model = SU.clone(src.scene);
  /* el robot (Xbot) ya mira hacia +z; los otros dos vienen al revés */
  model.rotation.y = bodyK === 'x' ? 0 : Math.PI;
  model.traverse((o) => { if (o.isMesh) { o.material = holo ? M.holo : pal.primary !== undefined ? avatarMaterial(bodyK, o.material, pal) : tinted(o.material, pal.female ? 0xffffff : pal.tint); o.castShadow = !holo; o.receiveShadow = !holo; o.frustumCulled = true; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.boundingSphere = o.geometry.boundingSphere.clone(); o.boundingSphere.radius *= 1.7; } });
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.add(model);
  const B = (n) => model.getObjectByName('mixamorig' + n);
  const bones = {
    spine: B('Spine'), spine1: B('Spine1'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
    lArm: B('LeftArm'), lFore: B('LeftForeArm'), lHand: B('LeftHand'), rArm: B('RightArm'), rFore: B('RightForeArm'), rHand: B('RightHand'),
    lUp: B('LeftUpLeg'), lLeg: B('LeftLeg'), lFoot: B('LeftFoot'), rUp: B('RightUpLeg'), rLeg: B('RightLeg'), rFoot: B('RightFoot'),
  };
  const mixer = new THREE.AnimationMixer(model), acts = {};
  for (const k of ['idle', 'walk', 'run']) { const a = mixer.clipAction(src.clips[k]); a.play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); acts[k] = a; }
  mixer.update(Math.random() * 3);
  const gunMount = new THREE.Group(); root.add(gunMount);
  const gun = new THREE.Mesh(undefined, holo ? M.holo : M.weapon); gun.castShadow = !holo; gun.visible = false; gunMount.add(gun);
  const tool = new THREE.Mesh(itemGeo({ kind: 'p' }), holo ? M.holo : M.weapon); tool.castShadow = !holo; tool.visible = false; root.add(tool);
  const glider = makeGlider(pal); root.add(glider);
  const blob = new THREE.Mesh(BLOB_G, blobMat()); blob.position.y = 0.035; blob.renderOrder = 1; blob.visible = !holo; root.add(blob);
  let acc = null, fit = null;
  const Hp = { model, bones, body, k: src.h / 1.83 };
  if (pal.fit && pal.fit.length && !holo && bones.spine2) {
    /* pose de reposo de cada hueso (la del archivo, sin animar) llevada al marco actual */
    {
      root.updateMatrixWorld(true); src.scene.updateMatrixWorld(true);
      const base = new THREE.Matrix4().copy(model.matrixWorld).multiply(new THREE.Matrix4().copy(src.scene.matrixWorld).invert());
      Hp.BW0 = (bone) => { const sb = src.scene.getObjectByName(bone.name); return sb ? base.clone().multiply(sb.matrixWorld) : bone.matrixWorld.clone(); };
      fit = makeOutfit(Hp, pal, bodyK);
    }
  }
  if (pal.acc && bones.head && !holo) {
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3(); bones.head.getWorldScale(ws);
    acc = makeAccessory(pal.acc, pal.accent ?? 0xffd23f, pal.secondary ?? 0x2a2d31);
    acc.scale.setScalar(1 / ws.y); bones.head.add(acc);
  }
  return { real: true, root, body, model, mixer, acts, bones, gun, gunMount, tool, glider, accG: acc, fit, auraM: Hp.auraM || null, orbG: Hp.orbG || null, blob, gunKey: '', k: src.h / 1.83, held: null, deadT: 0 };
}
export const MELEE = new Set(['propulsor', 'nunchakus']);
const isMelee = (it) => !!(it && it.kind === 'w' && MELEE.has(it.type));
export function setHeld(H, item, showTool = true) {
  if (!H.real) return setHeldMannequin(H, item);
  H.held = item; H.gun.visible = false;
  if (isDevice(item)) {
    const gk = 'd:' + item.type;
    if (H.gunKey !== gk) { H.gun.geometry = deviceGeo(item.type); H.gunKey = gk; }
    H.tool.visible = H.toolOn = false; H.toolKey = '';
    return;
  }
  const tk = item && item.kind === 'g' ? 'g:' + item.type : showTool ? 'p:' + (H.pick ? H.pick.id : '') : '';
  H.tool.visible = H.toolOn = !!tk;
  if (tk && H.toolKey !== tk) { H.tool.geometry = itemGeo(item && item.kind === 'g' ? item : { kind: 'p', pick: H.pick }); H.toolKey = tk; }
}
/* cinemática inversa: brazos y piernas que alcanzan un punto */
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _p3 = new THREE.Vector3(), _ax = new THREE.Vector3();
function worldRot(bone, q) {
  bone.getWorldQuaternion(_qb); _qb.premultiply(q);
  bone.parent.getWorldQuaternion(_qc).invert();
  bone.quaternion.copy(_qc.multiply(_qb)); bone.updateMatrixWorld(true);
}
function aimBone(bone, child, target) {
  bone.getWorldPosition(_p1); child.getWorldPosition(_p2);
  _p2.sub(_p1).normalize(); _p3.copy(target).sub(_p1).normalize();
  if (_p2.dot(_p3) > 0.99999) return;
  _qa.setFromUnitVectors(_p2, _p3); worldRot(bone, _qa);
}
function ik(up, lo, end, target, pole) {
  const A = up.getWorldPosition(new THREE.Vector3()), Bp = lo.getWorldPosition(new THREE.Vector3()), C = end.getWorldPosition(new THREE.Vector3());
  const l1 = A.distanceTo(Bp), l2 = Bp.distanceTo(C);
  const dir = target.clone().sub(A); const d = clamp(dir.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.004); dir.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const pv = pole.clone().sub(A); pv.addScaledVector(dir, -pv.dot(dir)); if (pv.lengthSq() < 1e-8) pv.set(0, -1, 0); pv.normalize();
  aimBone(up, lo, A.clone().addScaledVector(dir, a).addScaledVector(pv, h));
  aimBone(lo, end, A.addScaledVector(dir, d));
}
function bendAround(bone, axisWorld, ang) { _qa.setFromAxisAngle(axisWorld, ang); worldRot(bone, _qa); }
const L2W = (obj, x, y, z) => obj.localToWorld(new THREE.Vector3(x, y, z));
/* emotes: el cuerpo se mueve primero y después brazos y piernas con IK (izquierda = +x, adelante = +z) */
function emoteBody(Bd, id, t) {
  const s4 = Math.sin(t * 4);
  if (id === 'baile') { Bd.position.x = s4 * 0.08; Bd.position.y = Math.abs(Math.sin(t * 8)) * 0.04; Bd.rotation.z = s4 * 0.07; Bd.rotation.y = Math.sin(t * 2) * 0.35; }
  else if (id === 'festejo' || id === 'saltos') Bd.position.y = Math.abs(Math.sin(t * 6)) * (id === 'saltos' ? 0.14 : 0.07);
  else if (id === 'pasito') { Bd.position.y = Math.abs(Math.sin(t * 6)) * 0.03; Bd.rotation.y = Math.sin(t * 3) * 0.25; }
  else if (id === 'robot') { Bd.rotation.y = [0, 0.55, 0, -0.55][Math.floor(t * 2) % 4]; Bd.position.y = Math.floor(t * 4) % 2 ? 0.02 : 0; }
  else if (id === 'giro') { Bd.rotation.y = t * 7; Bd.position.y = 0.04 + Math.sin(t * 7) * 0.02; }
  else if (id === 'meditar') Bd.position.y = -0.52 + Math.sin(t * 1.5) * 0.03;
  else if (id === 'ola') Bd.rotation.z = Math.sin(t * 3) * 0.08;
}
function emoteLimbs(H, id, t) {
  const b = H.bones, Bd = H.body, k = H.k, A = (lx, ly, lz, ex, ey, ez, rx, ry, rz, fx, fy, fz) => { ik(b.lArm, b.lFore, b.lHand, L2W(Bd, lx, ly, lz), L2W(Bd, ex, ey, ez)); ik(b.rArm, b.rFore, b.rHand, L2W(Bd, rx, ry, rz), L2W(Bd, fx, fy, fz)); };
  const legs = (lx, ly, lz, rx, ry, rz, kp = 1) => { ik(b.lUp, b.lLeg, b.lFoot, L2W(Bd, lx, ly, lz), L2W(Bd, 0.2 * kp, 0.6, 1)); ik(b.rUp, b.rLeg, b.rFoot, L2W(Bd, rx, ry, rz), L2W(Bd, -0.2 * kp, 0.6, 1)); };
  const s = Math.sin, c = Math.cos;
  if (id === 'saludo') ik(b.rArm, b.rFore, b.rHand, L2W(Bd, -0.42 + s(t * 9) * 0.14, 1.95 * k, 0.12), L2W(Bd, -1.0, 1.35, -0.2));
  else if (id === 'aplauso') { const o = 0.035 + Math.abs(s(t * 7)) * 0.13; A(o, 1.28 * k, 0.36, 0.8, 1.1, -0.3, -o, 1.28 * k, 0.36, -0.8, 1.1, -0.3); }
  else if (id === 'festejo') { const y = 2.1 * k + s(t * 6) * 0.07; A(0.38, y, 0.06, 1.2, 1.7, 0, -0.38, y, 0.06, -1.2, 1.7, 0); }
  else if (id === 'baile') { const u = Math.max(0, s(t * 4)), v = Math.max(0, -s(t * 4)); A(0.45, 1.25 * k + u * 0.6, 0.25, 1.0, 1.2, -0.2, -0.45, 1.25 * k + v * 0.6, 0.25, -1.0, 1.2, -0.2); legs(0.14, 0.08 + u * 0.16, 0.12 * u, -0.14, 0.08 + v * 0.16, 0.12 * v); }
  else if (id === 'pasito') { const q = s(t * 6); A(0.3, 1.12 * k + q * 0.1, 0.28 + c(t * 6) * 0.08, 0.9, 1.0, -0.4, -0.3, 1.12 * k - q * 0.1, 0.28 - c(t * 6) * 0.08, -0.9, 1.0, -0.4); legs(0.15, 0.08 + Math.max(0, q) * 0.1, q * 0.28, -0.15, 0.08 + Math.max(0, -q) * 0.1, -q * 0.28); }
  else if (id === 'robot') { const P = [[0.45, 1.3, 0.38, -0.45, 1.3, 0.38], [0.5, 1.75, 0.0, -0.32, 1.0, 0.36], [0.32, 1.0, 0.36, -0.5, 1.75, 0.0], [0.62, 1.42, 0.0, -0.62, 1.42, 0.0]][Math.floor(t * 2) % 4]; A(P[0], P[1] * k, P[2], 0.9, 1.2, -0.3, P[3], P[4] * k, P[5], -0.9, 1.2, -0.3); }
  else if (id === 'helicoptero') { A(0.32, 1.02 * k, 0.04, 0.85, 1.15, -0.35, c(t * 9) * 0.32 - 0.1, 2.12 * k, s(t * 9) * 0.32, -0.8, 1.6, 0); }
  else if (id === 'giro') A(0.78, 1.42 * k, 0, 1.2, 1.5, -0.4, -0.78, 1.42 * k, 0, -1.2, 1.5, -0.4);
  else if (id === 'musculos') { const p = 1 + s(t * 5) * 0.04; A(0.42 * p, 1.62 * k, 0.04, 0.95, 1.38, -0.05, -0.42 * p, 1.62 * k, 0.04, -0.95, 1.38, -0.05); }
  else if (id === 'ola') { const w = s(t * 3) * 0.32; A(0.25 + w, 2.05 * k, 0.1, 1.1, 1.7, 0, -0.25 + w, 2.05 * k, 0.1, -1.1, 1.7, 0); }
  else if (id === 'meditar') { A(0.36, 0.86 * k, 0.4, 0.9, 1.0, -0.2, -0.36, 0.86 * k, 0.4, -0.9, 1.0, -0.2); ik(b.lUp, b.lLeg, b.lFoot, L2W(Bd, -0.16, 0.6, 0.42), L2W(Bd, 0.9, 0.75, 0.7)); ik(b.rUp, b.rLeg, b.rFoot, L2W(Bd, 0.16, 0.6, 0.38), L2W(Bd, -0.9, 0.75, 0.7)); }
  else if (id === 'saltos') { const u = (s(t * 6) + 1) / 2; A(0.3 + 0.25 * s(u * Math.PI), lerp(0.95, 2.1, u) * k, 0.04, 1.1, 1.3, -0.1, -0.3 - 0.25 * s(u * Math.PI), lerp(0.95, 2.1, u) * k, 0.04, -1.1, 1.3, -0.1); legs(0.14 + 0.2 * u, 0.06, 0.02, -0.14 - 0.2 * u, 0.06, 0.02, 1 + u); }
}
export function poseHumanoid(H, s) {
  if (!H.real) return poseMannequin(H, s);
  const dt = s.dt || 1 / 60, sp = s.speed, k = H.k;
  let wI = 1 - smooth(0.4, 1.8, sp), wR = smooth(3.8, 7, sp), wW = Math.max(0, 1 - wI - wR);
  const special = s.state !== 'ground' || s.dead > 0 || s.swim;
  if (special) { wI = 1; wW = 0; wR = 0; }
  /* salto: se mezcla suave hacia una pose en el aire (rodillas arriba, brazos abiertos) */
  const airT = s.air && !special && !s.emote ? 1 : 0;
  H.airK = (H.airK || 0) + (airT - (H.airK || 0)) * Math.min(1, dt * (airT ? 12 : 9));
  if (H.airK < 0.005) H.airK = 0;
  const aK = H.airK;
  if (aK > 0) { wI = wI * (1 - aK) + aK; wW *= 1 - aK; wR *= 1 - aK; }
  H.acts.idle.setEffectiveWeight(wI); H.acts.walk.setEffectiveWeight(wW); H.acts.run.setEffectiveWeight(wR);
  H.acts.walk.timeScale = clamp(sp / 1.7, 0.6, 1.7); H.acts.run.timeScale = clamp(sp / 6.4, 0.7, 1.4);
  if (s.dead > 0) { H.deadT += dt; if (H.deadT > 1.2) return; } else H.deadT = 0;
  if (H.orbG) { H.orbG.rotation.y += dt * 1.8; H.orbG.position.y = (1.15 + Math.sin((s.t || 0) * 1.7) * 0.06) * H.k; }
  H.model.visible = s.dist === undefined || s.dist < 380;
  if (!H.model.visible) return;
  if (!s.near) { H.acc = (H.acc || 0) + dt; if (H.acc < 0.1) return; H.mixer.update(H.acc); H.acc = 0; } else H.mixer.update(dt);
  H.body.rotation.set(0, 0, 0); H.body.position.set(0, 0, 0);
  if (s.state === 'fall') { H.body.rotation.x = 1.25; H.body.position.y = 0.75; }
  else if (s.swim) { H.body.rotation.x = 1.35; H.body.position.set(0, 0.45, -0.85); }
  else if (s.dead > 0) { H.body.rotation.x = -s.dead * 1.52; H.body.position.y = s.dead * 0.05; }
  const emo = s.emote && s.state === 'ground' && !s.swim && !(s.dead > 0) ? s.emote : null;
  if (emo) emoteBody(H.body, emo.id, emo.age);
  const showGun = !!(H.held && ((H.held.kind === 'w' && !isMelee(H.held)) || isDevice(H.held))) && s.state === 'ground' && !s.swim && !(s.dead > 0);
  if (!s.near) { H.gun.visible = false; H.tool.visible = false; return; }
  H.root.updateMatrixWorld(true);
  const b = H.bones, R = H.root, Bd = H.body;
  const right = _ax.set(-1, 0, 0).transformDirection(R.matrixWorld).clone();
  H.gun.visible = showGun; H.tool.visible = !!H.toolOn && s.state === 'ground' && !s.swim && !(s.dead > 0);
  if (s.dead > 0) return;
  const t = s.t || 0;
  if (emo) { H.tool.visible = false; H.gun.visible = false; emoteLimbs(H, emo.id, emo.age); return; }
  if (s.state === 'glide') {
    ik(b.lArm, b.lFore, b.lHand, L2W(Bd, 0.3, 2.12 * k, 0.05), L2W(Bd, 1.2, 1.6, 0));
    ik(b.rArm, b.rFore, b.rHand, L2W(Bd, -0.3, 2.12 * k, 0.05), L2W(Bd, -1.2, 1.6, 0));
    const sw = Math.sin(t * 2) * 0.08;
    ik(b.lUp, b.lLeg, b.lFoot, L2W(Bd, 0.14, 0.12 + sw, 0.12), L2W(Bd, 0.2, 0.6, 1));
    ik(b.rUp, b.rLeg, b.rFoot, L2W(Bd, -0.14, 0.16 - sw, 0.02), L2W(Bd, -0.2, 0.6, 1));
    return;
  }
  if (s.state === 'fall') {
    ik(b.lArm, b.lFore, b.lHand, L2W(Bd, 0.82, 1.55 * k, 0.32), L2W(Bd, 0.8, 1.2, -0.6));
    ik(b.rArm, b.rFore, b.rHand, L2W(Bd, -0.82, 1.55 * k, 0.32), L2W(Bd, -0.8, 1.2, -0.6));
    ik(b.lUp, b.lLeg, b.lFoot, L2W(Bd, 0.28, 0.32, -0.38), L2W(Bd, 0.3, 0.6, 1));
    ik(b.rUp, b.rLeg, b.rFoot, L2W(Bd, -0.28, 0.32, -0.38), L2W(Bd, -0.3, 0.6, 1));
    return;
  }
  if (s.swim) {
    const ph = t * 3.0;
    const stroke = (side, off) => {
      const u = (((ph + off) / (Math.PI * 2)) % 1 + 1) % 1, x = 0.24 * side;
      let p;
      if (u < 0.5) { const q = u / 0.5; p = [x * (1 + 0.3 * Math.sin(Math.PI * q)), lerp(2.0, 0.95, q) * k, 0.22 + 0.12 * Math.sin(Math.PI * q)]; }
      else { const q = (u - 0.5) / 0.5; p = [x + side * 0.32 * Math.sin(Math.PI * q), lerp(0.95, 2.0, q) * k, 0.05 - 0.32 * Math.sin(Math.PI * q)]; }
      return L2W(Bd, p[0], p[1], p[2]);
    };
    ik(b.lArm, b.lFore, b.lHand, stroke(1, 0), L2W(Bd, 0.9, 1.4, -0.3));
    ik(b.rArm, b.rFore, b.rHand, stroke(-1, Math.PI), L2W(Bd, -0.9, 1.4, -0.3));
    const fl = Math.sin(ph * 2.2) * 0.16;
    ik(b.lUp, b.lLeg, b.lFoot, L2W(Bd, 0.13, 0.06, fl), L2W(Bd, 0.15, 0.5, 1));
    ik(b.rUp, b.rLeg, b.rFoot, L2W(Bd, -0.13, 0.06, -fl), L2W(Bd, -0.15, 0.5, 1));
    return;
  }
  if (aK > 0.01) {
    const up = clamp((s.vy || 0) / 8, -1, 1), run = clamp((s.fwd || 0) / 6, 0, 1);
    const tgt = (end, v) => end.getWorldPosition(new THREE.Vector3()).lerp(v, aK);
    /* subiendo: rodillas al pecho; bajando: piernas se estiran para caer */
    const fy = lerp(0.5, 0.2, clamp(-up, 0, 1)) + 0.12 * clamp(up, 0, 1), fz = 0.12 + 0.18 * run;
    ik(b.lUp, b.lLeg, b.lFoot, tgt(b.lFoot, L2W(Bd, 0.12, fy * k + 0.08, fz)), L2W(Bd, 0.2, 0.7, 1));
    ik(b.rUp, b.rLeg, b.rFoot, tgt(b.rFoot, L2W(Bd, -0.12, (fy - 0.14 * run) * k + 0.04, -0.08 - 0.12 * run)), L2W(Bd, -0.2, 0.7, 1));
    if (!showGun && !s.using && !(s.swing > 0)) {
      const hy = lerp(1.25, 1.72, clamp(up * 0.5 + 0.5, 0, 1)) * k;
      ik(b.lArm, b.lFore, b.lHand, tgt(b.lHand, L2W(Bd, 0.55, hy, 0.18)), L2W(Bd, 0.9, 1.0, -0.4));
      ik(b.rArm, b.rFore, b.rHand, tgt(b.rHand, L2W(Bd, -0.55, hy, 0.18)), L2W(Bd, -0.9, 1.0, -0.4));
    }
    H.body.rotation.x = 0.12 * aK * clamp(up, 0, 1) * run;
  }
  if (showGun) {
    const aim = clamp(s.aim || 0, -1.0, 1.0);
    for (const bn of [b.spine, b.spine1, b.spine2]) bendAround(bn, right, aim * 0.16);
    _p1.set(0, 1, 0); bendAround(b.spine2, _p1, -0.22);
    const it = H.held, Wl = HOLD[it.type] ?? 0.46, oneH = Wl < 0.2;
    const pv = new THREE.Vector3(0, 1.43 * k, 0), off = new THREE.Vector3(-0.1, -0.08, oneH ? 0.5 : 0.36).applyAxisAngle(new THREE.Vector3(1, 0, 0), -aim);
    H.gunMount.position.copy(pv).add(off); H.gunMount.position.z -= (s.recoil || 0) * 0.06;
    H.gunMount.rotation.set(-aim - (s.recoil || 0) * 0.08, 0, 0);
    H.gunMount.updateMatrixWorld(true);
    const gm = H.gunMount;
    ik(b.rArm, b.rFore, b.rHand, gm.localToWorld(new THREE.Vector3(-0.015, -0.03, -0.07)), L2W(R, -0.7, 0.9, -0.3));
    if (s.reload > 0) { const r = Math.sin(s.reload * Math.PI); ik(b.lArm, b.lFore, b.lHand, gm.localToWorld(new THREE.Vector3(0.03, -0.18 - r * 0.12, 0.08)), L2W(R, 0.6, 0.8, 0.1)); }
    else ik(b.lArm, b.lFore, b.lHand, gm.localToWorld(new THREE.Vector3(0.02, -0.04, oneH ? -0.02 : Wl - 0.06)), L2W(R, 0.7, 0.8, 0.2));
    return;
  }
  if (s.using) {
    ik(b.lArm, b.lFore, b.lHand, L2W(R, 0.08, 1.22 * k, 0.34), L2W(R, 0.6, 0.9, 0));
    ik(b.rArm, b.rFore, b.rHand, L2W(R, -0.08, 1.22 * k, 0.34), L2W(R, -0.6, 0.9, 0));
  } else if (s.tool && s.swing > 0) {
    const w = s.swing;
    ik(b.rArm, b.rFore, b.rHand, L2W(R, -0.18, lerp(1.95, 1.0, w) * k, lerp(0.05, 0.62, w)), L2W(R, -0.8, 1.2, -0.4));
  }
  if (H.tool.visible) {
    const hp = b.rHand.getWorldPosition(new THREE.Vector3()), ep = b.rFore.getWorldPosition(new THREE.Vector3());
    const dir = hp.clone().sub(ep).normalize();
    const pos = hp.addScaledVector(dir, H.toolKey && H.toolKey.startsWith('g:') ? 0.07 : 0.3);
    H.tool.position.copy(R.worldToLocal(pos));
    const dl = dir.transformDirection(new THREE.Matrix4().copy(R.matrixWorld).invert());
    H.tool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dl);
  }
}

/* ---------- armas y objetos ---------- */
const geoCache = new Map();
const RAR_HEX = [0xb4bac1, 0x55cc5f, 0x3f97f0, 0xbb66f5, 0xf9ab2a, 0x8fe3ff, 0xff2b4e, 0xff5cf0];
/* distancia de la mano de apoyo sobre el arma (menos de 0.2 = se sostiene con una mano) */
const HOLD = { pistol: 0.1, chispa: 0.1, rayos: 0.1, rayo: 0.1, smg: 0.38, sniper: 0.5, silenciado: 0.5, misil: 0.3, cohetes: 0.3, minigun: 0.18 + 0.12, ondas: 0.25, garfio: 0.24, granadas: 0.4, trabuco: 0.42,
  hielo: 0.2, vallas: 0.3, portal: 0.22, soplador: 0.44, burbujas: 0.1, aspiradora: 0.1, linterna: 0.1, teletransporte: 0.1 };
const GLW = (hex, k = 2.2) => { const c = new THREE.Color(hex); return new THREE.Color(2 + c.r * k, 2 + c.g * k, 2 + c.b * k); };
const RAINBOW = [0xff3b3b, 0xff9a1f, 0xffe23a, 0x3dff6e, 0x34c6ff, 0x7a5cff, 0xff4fd8];
export function itemGeo(item) {
  const key = item.kind + (item.type || '') + (item.rar ?? '') + (item.pick ? 'p:' + item.pick.id : '');
  if (geoCache.has(key)) return geoCache.get(key);
  const P = [], poly = 0x111214, met = 0x2a2d31, wood = 0x6a3f22, acc = RAR_HEX[item.rar || 0];
  const B = (x, y, z, sx, sy, sz, c, rx = 0) => P.push([BOXG, mtx(x, y, z, rx, 0, 0, sx, sy, sz), c]);
  const C = (x, y, z, r, len, c, seg = 10) => P.push([new THREE.CylinderGeometry(r, r, len, seg), mtx(x, y, z, Math.PI / 2), c]);
  if (item.kind === 'w') {
    const t = item.type;
    if (t === 'ar') { B(0, 0.03, 0.05, 0.06, 0.11, 0.42, met); B(0, 0.095, 0.05, 0.035, 0.02, 0.38, poly); B(0, 0.035, 0.4, 0.066, 0.078, 0.28, poly); C(0, 0.04, 0.66, 0.014, 0.3, met); C(0, 0.04, 0.82, 0.022, 0.06, poly); B(0, 0.0, -0.31, 0.05, 0.11, 0.25, poly); B(0, -0.08, -0.04, 0.04, 0.12, 0.05, poly, 0.3); B(0, -0.1, 0.13, 0.04, 0.17, 0.08, met, 0.2); B(0, 0.135, 0.08, 0.04, 0.05, 0.09, poly); B(0, 0.02, 0.06, 0.064, 0.025, 0.22, acc); }
    else if (t === 'smg') { B(0, 0.03, 0.05, 0.055, 0.1, 0.3, met); B(0, 0.03, 0.27, 0.06, 0.07, 0.16, poly); C(0, 0.04, 0.42, 0.013, 0.16, met); B(0, -0.13, 0.12, 0.035, 0.22, 0.05, met); B(0, -0.08, -0.06, 0.04, 0.12, 0.05, poly, 0.25); B(0, 0.02, -0.2, 0.03, 0.05, 0.2, poly); B(0, 0.02, 0.06, 0.058, 0.025, 0.16, acc); }
    else if (t === 'shotgun') { C(0, 0.05, 0.42, 0.02, 0.62, met); C(0, 0.012, 0.35, 0.017, 0.48, met); B(0, 0.01, 0.34, 0.06, 0.06, 0.2, wood); B(0, 0.03, 0.0, 0.06, 0.1, 0.24, met); B(0, -0.02, -0.3, 0.055, 0.12, 0.34, wood, -0.12); B(0, -0.07, -0.06, 0.04, 0.1, 0.05, wood, 0.3); B(0, 0.04, 0.0, 0.064, 0.025, 0.14, acc); }
    else if (t === 'sniper') { C(0, 0.05, 0.62, 0.016, 0.78, met); B(0, 0.03, 0.06, 0.06, 0.1, 0.4, met); C(0, 0.14, 0.08, 0.03, 0.34, poly, 14); C(0, 0.14, 0.26, 0.038, 0.04, poly, 14); C(0, 0.14, -0.1, 0.035, 0.04, poly, 14); B(0, 0.0, -0.32, 0.055, 0.13, 0.32, poly); B(0, 0.0, 0.32, 0.06, 0.06, 0.3, poly); B(0, -0.08, -0.04, 0.04, 0.12, 0.05, poly, 0.3); B(0, 0.02, 0.06, 0.064, 0.025, 0.3, acc); }
    else if (t === 'pistol') { B(0, 0.04, 0.06, 0.035, 0.045, 0.2, met); B(0, 0.005, 0.04, 0.032, 0.03, 0.16, poly); B(0, -0.06, -0.01, 0.032, 0.11, 0.05, poly, 0.25); B(0, 0.04, 0.06, 0.037, 0.012, 0.1, acc); }
    else specialGeo(t, P, B, C);
  } else if (isDevice(item)) { geoCache.set(key, deviceGeo(item.type)); return geoCache.get(key);
  } else if (item.kind === 'g' || item.kind === 'coin' || item.kind === 'orb' || item.kind === 'caja') { gadgetGeo(item.kind === 'g' ? item.type : item.kind, P, B, C);
  } else if (item.kind === 'c') {
    const t = item.type;
    if (t === 'bandage') { P.push([new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16), mtx(0, 0, 0, 0, 0, Math.PI / 2), 0xf1ede2]); B(0, -0.06, 0.08, 0.1, 0.005, 0.18, 0xf1ede2); }
    else if (t === 'medkit') { B(0, 0, 0, 0.36, 0.22, 0.26, 0xf4f4f2); B(0, 0.112, 0, 0.16, 0.01, 0.05, 0xd1202a); B(0, 0.112, 0, 0.05, 0.01, 0.16, 0xd1202a); B(0, 0.13, 0, 0.12, 0.03, 0.03, 0x333333); }
    else { const big = t === 'bigshield'; P.push([new THREE.CylinderGeometry(big ? 0.11 : 0.07, big ? 0.12 : 0.08, big ? 0.3 : 0.2, 16), mtx(0, 0, 0), big ? 0x2a7bff : 0x6cc8ff]); P.push([new THREE.CylinderGeometry(0.04, 0.04, 0.05, 12), mtx(0, big ? 0.17 : 0.12, 0), 0xffffff]); }
  } else pickGeo(item.pick || PICK0, P);
  if (item.kind === 'p' && item.pick && item.pick.size > 1) for (const it of P) it[1] = it[1].clone().premultiply(new THREE.Matrix4().makeScale(item.pick.size, item.pick.size, item.pick.size));
  const g = mergeColored(P); g.computeBoundingSphere(); geoCache.set(key, g); return g;
}
/* picos de la tienda: forma + colores */
const PICK0 = { shape: 'pico', h: 0x6a4426, m: 0x55595e, a: 0x46f2e2 };
function pickGeo(pk, P) {
  const glw = (c, k = 1.4) => (pk.glow ? GLW(c, k) : c), h = pk.h, a = glw(pk.a), m = pk.glowHead ? GLW(pk.m, 0.9) : pk.m;
  const Bx = (x, y, z, sx, sy, sz, c, rz = 0) => P.push([BOXG, mtx(x, y, z, 0, 0, rz, sx, sy, sz), c]);
  const Co = (x, y, z, r, l, c, rz) => P.push([new THREE.ConeGeometry(r, l, 8), mtx(x, y, z, 0, 0, rz), c]);
  const Sp = (x, y, z, r, c, sx = 1, sy = 1, sz = 1) => P.push([new THREE.SphereGeometry(r, 12, 10), mtx(x, y, z, 0, 0, 0, sx, sy, sz), c]);
  const handle = (len = 0.82, r = 0.022) => { P.push([new THREE.CylinderGeometry(r, r * 1.15, len, 8), mtx(0, 0, 0), h]); P.push([new THREE.CylinderGeometry(r * 1.4, r * 1.4, 0.12, 8), mtx(0, -len / 2 + 0.08, 0), m]); };
  const s = pk.shape;
  if (s === 'pico') { handle(); Bx(0, 0.38, 0, 0.42, 0.06, 0.06, m); Co(0.27, 0.38, 0, 0.035, 0.14, a, -Math.PI / 2); Co(-0.25, 0.38, 0, 0.035, 0.1, m, Math.PI / 2); }
  else if (s === 'doble') { handle(); P.push([new THREE.TorusGeometry(0.26, 0.03, 6, 16, Math.PI * 0.8), mtx(0, 0.15, 0, 0, 0, Math.PI * 0.1), m]); Co(0.26, 0.2, 0, 0.032, 0.12, a, -2.2); Co(-0.26, 0.2, 0, 0.032, 0.12, a, 2.2); }
  else if (s === 'martillo') { handle(0.78); Bx(0, 0.4, 0, 0.3, 0.14, 0.14, m); Bx(0.16, 0.4, 0, 0.03, 0.16, 0.16, a); Bx(-0.16, 0.4, 0, 0.03, 0.16, 0.16, a); }
  else if (s === 'pala') { handle(0.8); Bx(0, 0.48, 0, 0.2, 0.26, 0.025, m); Co(0, 0.64, 0, 0.1, 0.08, m, 0); Bx(0, 0.36, 0, 0.08, 0.04, 0.04, a); }
  else if (s === 'hacha') { handle(); Bx(0.1, 0.36, 0, 0.18, 0.16, 0.025, m); Bx(0.19, 0.36, 0, 0.02, 0.2, 0.03, a); Bx(-0.04, 0.36, 0, 0.07, 0.07, 0.05, m); }
  else if (s === 'llave') { handle(0.7, 0.025); P.push([new THREE.TorusGeometry(0.08, 0.03, 6, 14, Math.PI * 1.4), mtx(0, 0.43, 0, 0, 0, -Math.PI * 0.2), m]); Sp(0, 0.43, 0, 0.025, a); }
  else if (s === 'rastrillo') { handle(0.9); Bx(0, 0.44, 0, 0.36, 0.04, 0.04, m); for (let i = 0; i < 7; i++) Bx(-0.15 + i * 0.05, 0.5, 0, 0.015, 0.09, 0.015, i % 2 ? a : m); }
  else if (s === 'cristal') { handle(); Bx(0, 0.38, 0, 0.22, 0.05, 0.05, m); P.push([new THREE.OctahedronGeometry(0.07, 0), mtx(0.2, 0.38, 0, 0, 0, 0.6, 1.8, 0.8, 0.8), glw(pk.a, 1.8)]); P.push([new THREE.OctahedronGeometry(0.05, 0), mtx(-0.18, 0.38, 0, 0, 0, -0.6, 1.5, 0.8, 0.8), glw(pk.a, 1.8)]); }
  else if (s === 'baston') { for (let i = 0; i < 8; i++) P.push([new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10), mtx(0, -0.35 + i * 0.1, 0), i % 2 ? m : h]); P.push([new THREE.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), mtx(-0.1, 0.45, 0), a]); }
  else if (s === 'remo') { handle(0.75, 0.02); Sp(0, 0.5, 0, 0.12, m, 0.8, 1.9, 0.18); Bx(0, 0.5, 0.025, 0.04, 0.3, 0.01, a); }
  else if (s === 'estrella') { handle(0.75, 0.018); for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2; P.push([new THREE.ConeGeometry(0.035, 0.11, 4), mtx(Math.sin(t) * 0.06, 0.48 + Math.cos(t) * 0.06, 0, 0, 0, -t), glw(pk.a, 2)]); } Sp(0, 0.48, 0, 0.045, glw(pk.m, 1.6)); }
  else if (s === 'pescado') { handle(0.6, 0.02); Sp(0, 0.45, 0, 0.13, m, 0.55, 1.4, 0.45); Co(0, 0.66, 0, 0.07, 0.1, a, Math.PI); Sp(0.04, 0.38, 0.05, 0.015, 0x111111); }
  else if (s === 'paleta') { handle(0.72, 0.012); P.push([new THREE.CylinderGeometry(0.15, 0.15, 0.04, 20), mtx(0, 0.5, 0, Math.PI / 2), m]); P.push([new THREE.TorusGeometry(0.1, 0.02, 6, 20), mtx(0, 0.5, 0.022), a]); P.push([new THREE.TorusGeometry(0.05, 0.015, 6, 16), mtx(0, 0.5, 0.022), h]); }
  else if (s === 'escoba') { handle(0.9, 0.018); P.push([new THREE.CylinderGeometry(0.03, 0.12, 0.26, 10), mtx(0, -0.55, 0), m]); Bx(0, -0.43, 0, 0.09, 0.03, 0.09, a); }
  else if (s === 'sarten') { handle(0.5, 0.022); P.push([new THREE.CylinderGeometry(0.17, 0.15, 0.05, 20), mtx(0, 0.42, 0, Math.PI / 2), m]); P.push([new THREE.CylinderGeometry(0.15, 0.15, 0.01, 20), mtx(0, 0.42, 0.03, Math.PI / 2), a]); }
  else if (s === 'cuchara') { handle(0.8, 0.02); Sp(0, 0.5, 0.02, 0.11, m, 0.9, 1.25, 0.35); Sp(0, 0.5, 0.045, 0.08, a, 0.85, 1.15, 0.12); }
  else if (s === 'guitarra') { handle(0.6, 0.02); Sp(0, 0.42, 0, 0.12, m, 1, 1, 0.35); Sp(0, 0.6, 0, 0.09, m, 1, 1, 0.35); P.push([new THREE.CylinderGeometry(0.035, 0.035, 0.02, 14), mtx(0, 0.47, 0.045, Math.PI / 2), 0x111111]); Bx(0, 0.4, 0.04, 0.1, 0.02, 0.01, a); Bx(0, 0.15, 0.03, 0.04, 0.22, 0.01, a); }
  else if (s === 'antorcha') { handle(0.7, 0.025); P.push([new THREE.CylinderGeometry(0.06, 0.04, 0.1, 10), mtx(0, 0.39, 0), m]); P.push([new THREE.ConeGeometry(0.06, 0.18, 10), mtx(0, 0.52, 0), GLW(pk.a, 2.2)]); Sp(0, 0.47, 0, 0.05, GLW(0xffd23f, 2.4)); }
  else if (s === 'pincel') { handle(0.75, 0.018); Bx(0, 0.4, 0, 0.06, 0.06, 0.035, 0xc9ced4); P.push([new THREE.ConeGeometry(0.04, 0.16, 10), mtx(0, 0.51, 0, Math.PI), m]); P.push([new THREE.ConeGeometry(0.025, 0.06, 8), mtx(0, 0.6, 0, Math.PI), a]); }
  else if (s === 'raqueta') { handle(0.5, 0.02); P.push([new THREE.TorusGeometry(0.13, 0.02, 6, 24), mtx(0, 0.42, 0, 0, 0, 0, 0.85, 1.15, 1), m]); for (let i = -2; i <= 2; i++) { Bx(i * 0.04, 0.42, 0, 0.005, 0.26, 0.005, a); Bx(0, 0.42 + i * 0.05, 0, 0.2, 0.005, 0.005, a); } }
  else if (s === 'helado') { handle(0.5, 0.018); P.push([new THREE.ConeGeometry(0.07, 0.2, 12), mtx(0, 0.35, 0, Math.PI), 0xd8a05a]); Sp(0, 0.47, 0, 0.075, m); Sp(0, 0.56, 0, 0.065, a); Sp(0.02, 0.62, 0.03, 0.015, 0xff3a3a); }
  else if (s === 'corazon') { handle(0.75, 0.016); for (const sx of [-1, 1]) Sp(sx * 0.045, 0.52, 0, 0.055, m, 1, 1, 0.5); P.push([new THREE.ConeGeometry(0.098, 0.12, 4), mtx(0, 0.45, 0, Math.PI, Math.PI / 4, 0, 1, 1, 0.5), m]); Sp(0, 0.5, 0.02, 0.025, a); }
  else if (s === 'rayo') { handle(0.6, 0.02); P.push([new THREE.BoxGeometry(0.06, 0.16, 0.03), mtx(0.02, 0.38, 0, 0, 0, -0.5), m]); P.push([new THREE.BoxGeometry(0.06, 0.16, 0.03), mtx(-0.01, 0.5, 0, 0, 0, -0.5), m]); P.push([new THREE.ConeGeometry(0.04, 0.14, 4), mtx(0.04, 0.62, 0, 0, 0, -0.5), a]); }
  else if (s === 'zanahoria') { P.push([new THREE.ConeGeometry(0.05, 0.75, 12), mtx(0, -0.02, 0, Math.PI), m]); for (let i = -1; i <= 1; i++) P.push([new THREE.ConeGeometry(0.02, 0.14, 6), mtx(i * 0.025, 0.42, 0, 0, 0, i * 0.35), a]); for (let i = 0; i < 4; i++) Bx(0, 0.25 - i * 0.12, 0.03, 0.04 - i * 0.006, 0.006, 0.01, h); }
  else if (s === 'bandera') { handle(0.95, 0.014); Bx(0.13, 0.36, 0, 0.24, 0.16, 0.008, m); Bx(0.13, 0.36, 0.005, 0.24, 0.05, 0.004, a); Sp(0, 0.48, 0, 0.022, a); }
  /* ??? : formas únicas */
  else if (s === 'u-prisma') {
    const RB = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff, 0xff5cf0];
    for (let i = 0; i < 6; i++) P.push([new THREE.CylinderGeometry(0.02, 0.022, 0.12, 6), mtx(0, -0.35 + i * 0.12, 0), GLW(RB[i], 0.9)]);
    for (let i = 0; i < 7; i++) { const t = -1.1 + i * (2.2 / 6); P.push([new THREE.CylinderGeometry(0.045, 0.02, 0.3, 6), mtx(Math.sin(t) * 0.16, 0.38 + Math.cos(t) * 0.16, 0, 0, 0, -t), GLW(RB[i], 2.2)]); }
    P.push([new THREE.OctahedronGeometry(0.07, 0), mtx(0, 0.36, 0, 0, 0.6, 0, 1, 1.4, 1), GLW(0xffffff, 2.6)]);
  }
  else if (s === 'u-arcoiris') {
    const RB = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff];
    handle(0.8, 0.02);
    RB.forEach((c, i) => P.push([new THREE.TorusGeometry(0.28 - i * 0.032, 0.016, 6, 26, Math.PI), mtx(0, 0.4, 0), GLW(c, 1.8)]));
    for (const sx of [-1, 1]) { Sp(sx * 0.25, 0.4, 0, 0.07, 0xffffff); Sp(sx * 0.2, 0.37, 0.03, 0.055, 0xffffff); Sp(sx * 0.3, 0.37, -0.02, 0.05, 0xffffff); }
    Sp(0, 0.4, 0, 0.04, GLW(0xfff35c, 2.6));
  }
  else if (s === 'u-holograma') {
    handle(0.78, 0.02);
    const E = (x, y, z, sx, sy, sz) => P.push([BOXG, mtx(x, y, z, 0, 0, 0, sx, sy, sz), GLW(0x46f2e2, 2.4)]);
    const hx = 0.17, hy = 0.09, hz = 0.09, cy = 0.42, t = 0.012;
    for (const y of [-hy, hy]) for (const z of [-hz, hz]) E(0, cy + y, z, hx * 2, t, t);
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) E(x, cy, z, t, hy * 2, t);
    for (const x of [-hx, hx]) for (const y of [-hy, hy]) E(x, cy + y, 0, t, t, hz * 2);
    P.push([BOXG, mtx(0, cy, 0, 0, 0, 0, hx * 1.8, hy * 1.8, hz * 1.8), 0x0a3a4a]);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; P.push([BOXG, mtx(Math.cos(a) * 0.3, cy + 0.12 * Math.sin(a * 2), Math.sin(a) * 0.3, a, a, 0, 0.05, 0.05, 0.05), GLW(i % 2 ? 0xff5cf0 : 0x46f2e2, 2)]); }
  }
  else if (s === 'u-infinito') {
    P.push([new THREE.CylinderGeometry(0.02, 0.026, 0.95, 8), mtx(0, -0.05, 0), h]);
    for (const sx of [-1, 1]) P.push([new THREE.TorusGeometry(0.095, 0.022, 8, 28), mtx(sx * 0.1, 0.5, 0, 0, 0, 0, 1, 0.8, 1), GLW(pk.m, 1.8)]);
    Sp(0, 0.5, 0, 0.035, GLW(pk.a, 2.6));
    for (let i = 0; i < 3; i++) P.push([BOXG, mtx(0.04 * (i % 2 ? -1 : 1), 0.33 - i * 0.07, 0.03, 0, 0, (i % 2 ? 0.6 : -0.6), 0.02, 0.08, 0.01), GLW(pk.a, 2)]);
    for (const y of [-0.3, 0.05]) P.push([new THREE.OctahedronGeometry(0.03, 0), mtx(0, y, 0, 0, 0.5, 0, 1, 1.5, 1), GLW(pk.a, 2)]);
  }
  else if (s === 'u-caleido') {
    handle(0.7, 0.02);
    const KC = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff, 0xff5cf0, 0xffffff];
    for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; P.push([new THREE.ConeGeometry(0.06, 0.16, 3), mtx(Math.sin(t) * 0.1, 0.48 + Math.cos(t) * 0.1, -0.02, 0, 0, -t, 1, 1, 0.25), GLW(KC[i % 8], 1.4)]); }
    for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI * 2 + 0.2; P.push([new THREE.ConeGeometry(0.035, 0.2, 4), mtx(Math.sin(t) * 0.2, 0.48 + Math.cos(t) * 0.2, 0.01, 0, 0, -t), GLW(KC[(i + 3) % 8], 2.2)]); }
    Sp(0, 0.48, 0.03, 0.05, GLW(0xffffff, 2.8));
  }
  else { handle(); Bx(0, 0.38, 0, 0.42, 0.06, 0.06, m); }
  /* SECRETO: cada uno con su adorno propio */
  const dc = pk.deco, A = (c, k = 2) => GLW(c, k);
  if (dc === 'cuernos') for (const sx of [-1, 1]) { P.push([new THREE.ConeGeometry(0.035, 0.2, 8), mtx(sx * 0.12, 0.52, 0, 0, 0, -sx * 0.5), A(pk.m)]); P.push([new THREE.ConeGeometry(0.02, 0.1, 8), mtx(sx * 0.17, 0.6, 0, 0, 0, -sx * 1.1), A(pk.a)]); }
  else if (dc === 'eclipse') { P.push([new THREE.CylinderGeometry(0.2, 0.2, 0.01, 30), mtx(0, 0.42, -0.06, Math.PI / 2), 0x050507]); P.push([new THREE.TorusGeometry(0.21, 0.014, 6, 32), mtx(0, 0.42, -0.055), A(pk.a, 2.6)]); }
  else if (dc === 'tentaculos') for (let i = 0; i < 4; i++) P.push([new THREE.TorusGeometry(0.08, 0.016, 6, 14, Math.PI * 1.2), mtx(-0.09 + i * 0.06, 0.25 - (i % 2) * 0.04, 0.02, 0, 0, Math.PI * 0.6 + i * 0.3), A(pk.a, 1.4)]);
  else if (dc === 'nube') for (let i = 0; i < 9; i++) { const t = i * 0.7; Sp(Math.cos(t) * (0.1 + i * 0.012), 0.48 + Math.sin(t * 1.3) * 0.09, Math.sin(t) * 0.06, 0.03 + (i % 3) * 0.012, A(i % 2 ? pk.m : pk.a, 1.6)); }
  else if (dc === 'espiral') for (let i = 0; i < 16; i++) { const t = i * 0.8; P.push([BOXG, mtx(Math.cos(t) * 0.07, -0.35 + i * 0.05, Math.sin(t) * 0.07, t, t, 0, 0.03, 0.03, 0.03), A(i % 2 ? pk.m : pk.a, 2)]); }
  else if (dc === 'cristales') for (let i = 0; i < 5; i++) P.push([new THREE.OctahedronGeometry(0.04 + (i % 2) * 0.02, 0), mtx(0.05 + i * 0.03, 0.46 + (i % 3) * 0.04, (i % 2 ? 0.03 : -0.03), 0, i, 0.3 * i, 0.8, 1.9, 0.8), i % 2 ? 0x14141a : A(pk.a, 1.8)]);
  else if (dc === 'cometa') { P.push([new THREE.ConeGeometry(0.06, 0.36, 10, 1, true), mtx(-0.18, 0.62, 0, 0, 0, 1.1), A(pk.m, 1.2)]); for (let i = 0; i < 5; i++) Sp(-0.12 - i * 0.05, 0.58 + i * 0.03, 0, 0.022 - i * 0.003, A(pk.a, 2.2)); }
  else if (dc === 'llamas') for (let i = 0; i < 5; i++) P.push([new THREE.ConeGeometry(0.035 + (i % 2) * 0.015, 0.14 + (i % 3) * 0.05, 8), mtx(-0.08 + i * 0.04, 0.66 + (i % 3) * 0.02, 0, 0, 0, (i - 2) * 0.15), A(i % 2 ? 0xffd23f : 0xff5a10, 2.2)]);
  else if (dc === 'rayos') for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) P.push([BOXG, mtx(sx * (0.16 + (i % 2) * 0.03), 0.62 - i * 0.07, 0.02, 0, 0, sx * (i % 2 ? 0.7 : -0.7), 0.02, 0.09, 0.01), A(pk.m, 2.4)]);
  else if (dc === 'alas') { for (const sx of [-1, 1]) { Sp(sx * 0.16, 0.3, 0, 0.12, A(pk.m, 1.2), 1.3, 0.45, 0.08); Sp(sx * 0.12, 0.25, 0, 0.08, A(pk.a, 1.2), 1.2, 0.4, 0.08); } Sp(0, 0.3, 0.03, 0.035, A(pk.a, 2.4)); }
  /* los de más rareza (hasta Ultra) vienen con adornos que brillan */
  const r = pk.rar >= 6 ? 0 : pk.rar || 0;
  if (r >= 3) { P.push([new THREE.TorusGeometry(0.2, 0.012, 6, 28), mtx(0, 0.42, 0, Math.PI / 2), GLW(pk.a, 1.6)]); }
  if (r >= 4) { for (let i = 0; i < 3; i++) { const t = i / 3 * Math.PI * 2; P.push([new THREE.OctahedronGeometry(0.03, 0), mtx(Math.cos(t) * 0.24, 0.44 + Math.sin(t * 2) * 0.03, Math.sin(t) * 0.24, 0, t, 0, 1, 1.8, 1), GLW(pk.a, 2.2)]); } P.push([new THREE.SphereGeometry(0.035, 10, 8), mtx(0, -0.43, 0), GLW(pk.m, 1.8)]); }
  if (r >= 5) { P.push([new THREE.TorusGeometry(0.26, 0.014, 6, 28), mtx(0, 0.42, 0, 0.6, 0.4, 0), GLW(pk.m, 1.8)]); for (let i = 0; i < 4; i++) P.push([new THREE.ConeGeometry(0.018, 0.09, 6), mtx(0, -0.1 + i * 0.12, 0.03, -Math.PI / 2), GLW(pk.a, 1.6)]); }
  if (r >= 6) { P.push([new THREE.TorusGeometry(0.31, 0.016, 6, 32), mtx(0, 0.42, 0, -0.6, -0.4, 0), GLW(pk.a, 2.4)]); for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; P.push([new THREE.ConeGeometry(0.025, 0.12, 6), mtx(Math.cos(t) * 0.12, 0.42 + Math.sin(t) * 0.12, 0, 0, 0, t - Math.PI / 2), GLW(pk.m, 2)]); } }
  if (r >= 7) { const cols = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff]; cols.forEach((c, i) => { const t = i / 6 * Math.PI * 2; P.push([new THREE.SphereGeometry(0.03, 8, 6), mtx(Math.cos(t) * 0.36, 0.42, Math.sin(t) * 0.36), GLW(c, 2.6)]); }); }
}
/* gadgets (sin violencia), monedas y orbes */
function gadgetGeo(t, P, B, C) {
  const dark = 0x1c1e21, met = 0x2a2d31, chrome = 0xc9ced4;
  const S = (x, y, z, r, c, sx = 1, sy = 1, sz = 1) => P.push([new THREE.SphereGeometry(r, 16, 12), mtx(x, y, z, 0, 0, 0, sx, sy, sz), c]);
  const Cy = (x, y, z, r, len, c, seg = 16, r2) => P.push([new THREE.CylinderGeometry(r, r2 ?? r, len, seg), mtx(x, y, z), c]);
  const Tz = (x, y, z, R, r, c, rx = 0) => P.push([new THREE.TorusGeometry(R, r, 8, 24), mtx(x, y, z, rx), c]);
  if (t === 'coin') { P.push([new THREE.CylinderGeometry(0.16, 0.16, 0.035, 24), mtx(0, 0, 0, Math.PI / 2), 0xf2c230]); Tz(0, 0, 0.019, 0.12, 0.01, 0xd4a020); B(0, 0, 0.02, 0.05, 0.11, 0.008, 0xd4a020); }
  else if (t === 'caja') { B(0, 0, 0, 0.62, 0.62, 0.62, 0xf2c230); for (const [x, y, z, sx, sy, sz] of [[0, 0.31, 0, 0.66, 0.03, 0.66], [0, -0.31, 0, 0.66, 0.03, 0.66], [0.31, 0, 0.31, 0.04, 0.66, 0.04], [-0.31, 0, 0.31, 0.04, 0.66, 0.04], [0.31, 0, -0.31, 0.04, 0.66, 0.04], [-0.31, 0, -0.31, 0.04, 0.66, 0.04]]) B(x, y, z, sx, sy, sz, GLW(0xffe9a0, 1.4)); for (const sd of [1, -1]) { B(0, 0.1, sd * 0.312, 0.16, 0.05, 0.01, GLW(0xffffff, 1.2)); B(0.06, 0.04, sd * 0.312, 0.05, 0.1, 0.01, GLW(0xffffff, 1.2)); B(0, -0.04, sd * 0.312, 0.05, 0.06, 0.01, GLW(0xffffff, 1.2)); B(0, -0.16, sd * 0.312, 0.05, 0.05, 0.01, GLW(0xffffff, 1.2)); } }
  else if (t === 'orb') { S(0, 0, 0, 0.13, GLW(0x6ff7ff, 2.6)); Tz(0, 0, 0, 0.19, 0.012, GLW(0xffffff, 1.5), Math.PI / 2); }
  else if (t === 'turbo') { B(0, -0.04, 0.02, 0.1, 0.035, 0.26, 0xf4f4f0); B(0, 0.02, -0.03, 0.095, 0.09, 0.17, 0xe8463c); B(0, 0.03, 0.08, 0.09, 0.05, 0.1, 0xe8463c, 0.4); for (const sx of [-1, 1]) B(sx * 0.049, 0.0, 0.0, 0.004, 0.025, 0.2, GLW(0xffd23f, 2)); }
  else if (t === 'garfio') specialGeo('garfio', P, B, C);
  else if (t === 'impulso') { Cy(0, 0, 0, 0.14, 0.03, 0x2a2d31); Cy(0, 0.018, 0, 0.12, 0.01, GLW(0x6ff7ff, 1.6)); for (let i = 0; i < 4; i++) Tz(0, -0.05 - i * 0.03, 0, 0.06, 0.01, chrome, Math.PI / 2); Cy(0, -0.17, 0, 0.1, 0.03, met); }
  else if (t === 'radar') { B(0, 0, 0, 0.12, 0.18, 0.04, 0x2f3a46); B(0, 0.02, 0.022, 0.09, 0.09, 0.004, GLW(0x37e08b, 1.6)); P.push([new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mtx(0, 0.13, 0, -0.6), chrome]); Cy(0, 0.1, 0, 0.008, 0.05, chrome); }
  else if (t === 'senuelo') { Cy(0, -0.06, 0, 0.08, 0.05, met); P.push([new THREE.ConeGeometry(0.09, 0.22, 16, 1, true), mtx(0, 0.08, 0, Math.PI), GLW(0x46f2e2, 1.4)]); S(0, 0.2, 0, 0.035, GLW(0x46f2e2, 2.4)); }
  else if (t === 'capa') { B(0, 0, 0, 0.2, 0.06, 0.16, 0x4a5a8a); B(0, 0.035, 0, 0.21, 0.01, 0.17, GLW(0xbfe8ff, 0.8)); B(0, 0.04, -0.06, 0.06, 0.03, 0.03, 0xe0b040); }
  else if (t === 'disfraz') { B(0, 0, 0, 0.18, 0.18, 0.18, 0xb08a5a); B(0, 0, 0.091, 0.04, 0.09, 0.004, 0xf2c230); B(0, 0.065, 0.091, 0.08, 0.025, 0.004, 0xf2c230); B(0, -0.06, 0.091, 0.025, 0.025, 0.004, 0xf2c230); }
  else if (t === 'escudo') { S(0, 0, 0, 0.11, GLW(0x7ab8ff, 1.0)); Tz(0, 0, 0, 0.15, 0.012, chrome, Math.PI / 2); Tz(0, 0, 0, 0.15, 0.012, chrome, 0); }
  else if (t === 'jetpack') { B(0, 0, -0.02, 0.2, 0.22, 0.08, 0x3a3f44); for (const sx of [-1, 1]) { Cy(sx * 0.06, 0, 0.04, 0.045, 0.24, chrome); P.push([new THREE.ConeGeometry(0.04, 0.06, 12), mtx(sx * 0.06, -0.15, 0.04, Math.PI), GLW(0xff9a2a, 2)]); } B(0, 0.08, -0.02, 0.21, 0.02, 0.085, 0xe8463c); }
  else if (t === 'alas') { for (const sx of [-1, 1]) { B(sx * 0.13, 0.03, 0, 0.24, 0.015, 0.12, 0xf4f6f8, 0); B(sx * 0.13, 0.04, 0, 0.22, 0.004, 0.1, GLW(0x9ad8ff, 1.2)); } Cy(0, 0, 0, 0.03, 0.08, 0xe0b040); }
  else if (t === 'hielo') { Cy(0, -0.1, 0, 0.022, 0.26, 0xd8dde2); Tz(0, 0.03, 0, 0.035, 0.008, 0x9fe8ff, Math.PI / 2); P.push([new THREE.OctahedronGeometry(0.07, 0), mtx(0, 0.12, 0, 0, 0.4, 0, 1, 1.6, 1), GLW(0x9fe8ff, 1.8)]); for (let i = 0; i < 3; i++) { const a = i * 2.1; P.push([new THREE.OctahedronGeometry(0.025, 0), mtx(Math.cos(a) * 0.06, 0.05, Math.sin(a) * 0.06, 0, a, 0.5, 1, 1.8, 1), GLW(0xcff6ff, 1.4)]); } }
  else if (t === 'trampolin') { Cy(0, 0.03, 0, 0.15, 0.012, 0x1a2a4a, 24); Tz(0, 0.035, 0, 0.155, 0.014, 0x3a8ae8, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; Cy(Math.cos(a) * 0.14, -0.04, Math.sin(a) * 0.14, 0.008, 0.13, chrome, 8); } }
  else if (t === 'portal') { Tz(-0.04, 0, 0, 0.1, 0.018, GLW(0xff8a2a, 2.2)); Tz(0.04, 0, 0, 0.1, 0.018, GLW(0x3aa8ff, 2.2), 0); P.push([new THREE.CircleGeometry(0.085, 20), mtx(-0.04, 0, 0.001), GLW(0xffc890, 1)]); }
  else if (t === 'nube') { S(0, 0, 0, 0.09, 0xffffff); S(-0.08, -0.02, 0, 0.065, 0xf4f6f8); S(0.08, -0.02, 0, 0.07, 0xf4f6f8); S(0.03, 0.05, 0.02, 0.06, 0xffffff); }
  else if (t === 'iman') { P.push([new THREE.TorusGeometry(0.09, 0.035, 10, 20, Math.PI), mtx(0, 0.03, 0, 0, 0, 0), 0xe8463c]); for (const sx of [-1, 1]) B(sx * 0.09, -0.04, 0, 0.07, 0.08, 0.07, chrome); }
  else if (t === 'globos') { const cs = [0xe84a3a, 0x3a8ae8, 0xf2c23a]; cs.forEach((c, i) => { S((i - 1) * 0.07, 0.14 + (i % 2) * 0.03, 0, 0.06, c, 1, 1.2, 1); Cy((i - 1) * 0.035, -0.02, 0, 0.003, 0.2, 0xeeeeee, 4); }); }
  else if (t === 'humo') { Cy(0, -0.05, 0, 0.05, 0.16, 0x6a5acd); Cy(0, 0.04, 0, 0.035, 0.03, 0x2a2d31); S(0.02, 0.13, 0, 0.06, 0xff6ab0); S(-0.05, 0.1, 0.02, 0.045, 0x6ac8ff); S(0.06, 0.09, -0.02, 0.04, 0xffe06a); }
  else if (t === 'miel') { Cy(0, 0, 0, 0.075, 0.14, 0xe8a020); Cy(0, 0.085, 0, 0.065, 0.03, 0x8a5a2a); Cy(0, 0.0, 0.0, 0.077, 0.06, 0xf2e6c8); S(0, 0.11, 0, 0.03, 0xe8a020, 1.4, 0.6, 1.4); }
  else if (t === 'banana') { P.push([new THREE.TorusGeometry(0.12, 0.032, 10, 18, Math.PI * 0.85), mtx(0, -0.04, 0, 0, 0, 0.3), 0xf2d23a]); B(0.1, 0.06, 0, 0.02, 0.03, 0.02, 0x5a4020); }
  else if (t === 'soplador') { Cy(0, 0.04, 0.02, 0.09, 0.05, 0x3a8ae8, 20); for (let i = 0; i < 3; i++) B(Math.cos(i * 2.1) * 0.04, 0.04, 0.05 + Math.sin(i * 2.1) * 0.04, 0.06, 0.006, 0.025, 0xf4f4f0); B(0, -0.07, 0, 0.035, 0.13, 0.04, 0x2a2d31); }
  else if (t === 'paraguas') { P.push([new THREE.ConeGeometry(0.17, 0.08, 10), mtx(0, 0.14, 0), 0xe84a3a]); Cy(0, 0.0, 0, 0.007, 0.28, 0x2a2a2a, 6); P.push([new THREE.TorusGeometry(0.025, 0.006, 6, 12, Math.PI), mtx(0.025, -0.14, 0, 0, 0, Math.PI), 0x2a2a2a]); }
  else if (t === 'hongo') { Cy(0, -0.03, 0, 0.04, 0.1, 0xf4efe4); P.push([new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(0, 0.02, 0), 0xe8463c]); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; S(Math.cos(a) * 0.06, 0.075, Math.sin(a) * 0.06, 0.014, 0xffffff); } }
  else if (t === 'botas') { B(0, -0.02, 0.02, 0.08, 0.06, 0.16, 0x4ac86a); B(0, 0.05, -0.03, 0.075, 0.1, 0.08, 0x4ac86a); for (let i = 0; i < 3; i++) Tz(0, -0.07 - i * 0.022, 0.02, 0.035, 0.007, chrome, Math.PI / 2); }
  else if (t === 'teletransporte') { B(0, -0.03, 0, 0.08, 0.15, 0.04, 0x2a2d31); S(0, 0.07, 0, 0.04, GLW(0xc08aff, 2.2)); Cy(0.03, 0.08, 0, 0.004, 0.06, chrome, 6); B(0, -0.03, 0.021, 0.05, 0.04, 0.004, GLW(0xc08aff, 1)); }
  else if (t === 'escalera') { for (const sx of [-1, 1]) B(sx * 0.06, 0, 0, 0.02, 0.3, 0.02, 0xc89058); for (let i = 0; i < 5; i++) B(0, -0.12 + i * 0.06, 0, 0.11, 0.012, 0.015, 0xb07840); }
  else if (t === 'brujula') { Cy(0, 0, 0, 0.09, 0.03, 0xd4a640, 24); Cy(0, 0.016, 0, 0.078, 0.004, 0xf4f0e2, 24); B(0, 0.022, 0.02, 0.012, 0.004, 0.07, 0xe8463c); B(0, 0.022, -0.02, 0.012, 0.004, 0.05, 0x2a2d31); }
  else if (t === 'patineta') { B(0, 0, 0, 0.09, 0.015, 0.3, 0x2a2d31); B(0, -0.012, 0, 0.07, 0.006, 0.26, GLW(0x46f2e2, 2)); for (const sz of [-1, 1]) B(0, 0.009, sz * 0.13, 0.085, 0.004, 0.03, 0xe8463c); }
  else if (t === 'bateria') { Cy(0, 0, 0, 0.055, 0.2, 0x2a2d31); Cy(0, 0.11, 0, 0.025, 0.025, chrome); Cy(0, 0.0, 0, 0.057, 0.05, GLW(0x6ff7ff, 1.8)); }
  else if (t === 'gelatina') { B(0, 0, 0, 0.18, 0.15, 0.12, 0x5ce08a); B(0, 0.08, 0, 0.19, 0.012, 0.13, 0x9af0b0); }
  else if (t === 'reloj') { P.push([new THREE.ConeGeometry(0.06, 0.1, 14), mtx(0, 0.05, 0, Math.PI), GLW(0xffc860, 0.7)]); P.push([new THREE.ConeGeometry(0.06, 0.1, 14), mtx(0, -0.05, 0), GLW(0xffc860, 0.7)]); for (const y of [-0.11, 0.11]) Cy(0, y, 0, 0.075, 0.02, 0x8a5a2a); for (const a of [0, 2.1, 4.2]) Cy(Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07, 0.006, 0.22, 0x8a5a2a, 6); }
  else if (t === 'jabon') { Cy(0, -0.02, 0, 0.07, 0.2, 0x7ad8ff); Cy(0, 0.1, 0, 0.03, 0.05, 0xffffff); B(0, 0.13, 0.03, 0.02, 0.02, 0.07, 0xffffff); S(0.08, 0.12, 0, 0.035, 0xd8f4ff); S(-0.07, 0.16, 0.02, 0.025, 0xd8f4ff); }
  else if (t === 'cohete') { Cy(0, 0, 0, 0.055, 0.26, 0xf4f4f0); P.push([new THREE.ConeGeometry(0.055, 0.1, 14), mtx(0, 0.18, 0), 0xe8463c]); for (let i = 0; i < 3; i++) { const a = i * 2.094; B(Math.cos(a) * 0.06, -0.1, Math.sin(a) * 0.06, 0.012, 0.08, 0.05, 0xe8463c); } P.push([new THREE.ConeGeometry(0.035, 0.08, 10), mtx(0, -0.17, 0, Math.PI), GLW(0xff9a2a, 2)]); S(0, 0.04, 0.05, 0.02, 0x3a8ae8); }
  else if (t === 'aspiradora') { B(0, 0, 0, 0.14, 0.12, 0.2, 0x8a5cff); Cy(0, 0.02, 0.16, 0.04, 0.14, 0x2a2d31); Cy(0, 0.02, 0.25, 0.06, 0.03, 0xc9ced4); B(0, 0.1, -0.02, 0.03, 0.08, 0.1, 0x2a2d31); S(0, 0.07, 0.06, 0.02, GLW(0x6ff7ff, 1.6)); }
  else if (t === 'camaleon') { Cy(0, -0.04, 0, 0.07, 0.14, 0xc9ced4); Cy(0, 0.04, 0, 0.072, 0.02, 0x2a2d31); for (const [x, c2] of [[-0.03, 0x5ce08a], [0.0, 0xffd23f], [0.03, 0x5cd8ff]]) S(x, 0.07, 0, 0.03, c2); Cy(0.08, 0.05, 0, 0.008, 0.18, 0x6a4426, 6); }
  else if (t === 'burbujas') { B(0, -0.04, 0, 0.16, 0.12, 0.12, 0x5cd8ff); Cy(0, 0.04, 0.08, 0.03, 0.08, 0xffb8f0); for (let i = 0; i < 4; i++) S(-0.08 + i * 0.06, 0.12 + (i % 2) * 0.05, 0.04, 0.03 + (i % 2) * 0.012, 0xd8f4ff); }
  else if (t === 'pogo') { Cy(0, 0, 0, 0.018, 0.4, 0xc9ced4, 8); B(0, 0.08, 0, 0.2, 0.025, 0.06, 0xe8463c); for (let i = 0; i < 5; i++) Tz(0, -0.12 - i * 0.02, 0, 0.03, 0.006, 0x2a2d31, Math.PI / 2); Cy(0, -0.21, 0, 0.03, 0.03, 0x2a2d31); B(0, 0.2, 0, 0.16, 0.02, 0.02, 0x2a2d31); }
  else if (t === 'linterna') { Cy(0, -0.04, 0, 0.035, 0.18, 0x2a2d31); P.push([new THREE.CylinderGeometry(0.06, 0.035, 0.07, 14), mtx(0, 0.08, 0), 0xc9ced4]); Cy(0, 0.115, 0, 0.058, 0.01, GLW(0xfff2a6, 2.4)); B(0.03, -0.02, 0, 0.01, 0.03, 0.02, 0xffd23f); }
  else if (t === 'silbato') { Cy(0, 0, 0, 0.05, 0.08, 0xffd23f, 16); P.push([new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), mtx(0, 0, 0, Math.PI / 2), 0xffd23f]); B(0.08, 0.02, 0, 0.1, 0.03, 0.035, 0xffd23f); Tz(-0.06, 0.02, 0, 0.02, 0.005, 0x2a2d31); }
  else if (t === 'sorpresa') { B(0, 0, 0, 0.2, 0.2, 0.2, 0xe8463c); B(0, 0, 0, 0.21, 0.21, 0.04, 0xffd23f); B(0, 0, 0, 0.04, 0.21, 0.21, 0xffd23f); for (const sx of [-1, 1]) Tz(sx * 0.04, 0.13, 0, 0.035, 0.012, 0xffd23f, 0.3); }
  else if (t === 'puente') { const cs = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff]; cs.forEach((c2, i) => P.push([new THREE.TorusGeometry(0.16 - i * 0.018, 0.012, 6, 20, Math.PI), mtx(0, -0.04, 0), GLW(c2, 0.8)])); B(0, -0.06, 0, 0.36, 0.02, 0.08, 0xc9ced4); }
  else if (t === 'rebobinar') { Cy(0, 0, 0, 0.1, 0.035, 0xb48aff, 22); Cy(0, 0.02, 0, 0.085, 0.006, 0xf4f0e2, 22); B(0, 0.025, 0.03, 0.01, 0.004, 0.06, 0x2a2d31); B(0.02, 0.025, 0, 0.04, 0.004, 0.01, 0x2a2d31); Tz(0, 0, 0, 0.12, 0.012, GLW(0xb48aff, 1.4), Math.PI / 2); P.push([new THREE.ConeGeometry(0.03, 0.05, 3), mtx(0.12, 0, 0.03, Math.PI / 2, 0, 0), GLW(0xb48aff, 1.4)]); }
  else if (t === 'pelota') { S(0, 0, 0, 0.13, 0xff5c5c); Tz(0, 0, 0, 0.131, 0.012, 0xffffff, Math.PI / 2); Tz(0, 0, 0, 0.131, 0.012, 0xfff35c); }
  else if (t === 'remolino') { const cs = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff, 0xff5cf0]; for (let i = 0; i < 14; i++) { const a = i * 0.9, r = 0.04 + i * 0.012; B(Math.cos(a) * r, -0.1 + i * 0.016, Math.sin(a) * r, 0.03, 0.006, 0.03, GLW(cs[i % 7], 1.6)); } S(0, -0.13, 0, 0.03, GLW(0xff2b4e, 2)); }
  else if (t === 'gigante') { Cy(0, -0.06, 0, 0.05, 0.12, 0xf4efe4); P.push([new THREE.SphereGeometry(0.14, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(0, 0.0, 0), GLW(0xff5cf0, 1.2)]); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; S(Math.cos(a) * 0.09, 0.08, Math.sin(a) * 0.09, 0.022, GLW(0xfff35c, 2)); } }
  else if (t === 'vallas') { B(0, 0, 0.02, 0.1, 0.12, 0.26, 0xff7a2a); B(0, 0.075, 0.0, 0.08, 0.03, 0.2, 0xf4f4f0); Cy(0, 0.0, 0.17, 0.045, 0.06, 0xf4f4f0); P.push([new THREE.CylinderGeometry(0.035, 0.035, 0.012, 14), mtx(0, 0, 0.2, Math.PI / 2), GLW(0xffd23f, 2)]); B(0, -0.1, -0.04, 0.07, 0.14, 0.06, 0x2a2d31); for (let i = 0; i < 3; i++) B(0.052, 0.0, -0.06 + i * 0.07, 0.004, 0.1, 0.03, i % 2 ? 0xffffff : 0xff3a2a); }
  else if (t === 'tornado') { for (let i = 0; i < 5; i++) Tz(0, -0.12 + i * 0.065, 0, 0.04 + i * 0.03, 0.012, GLW(0xbfe0ff, 0.5 + i * 0.2), Math.PI / 2); S(0, -0.16, 0, 0.03, GLW(0xff2b4e, 1.6)); }
  else if (t === 'ventisca') { for (let i = 0; i < 3; i++) P.push([BOXG, mtx(0, 0, 0, 0, 0, i * Math.PI / 3, 0.32, 0.03, 0.03), GLW(0x9fe8ff, 1.6)]); S(0, 0, 0, 0.06, GLW(0xffffff, 2)); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; S(Math.cos(a) * 0.16, Math.sin(a) * 0.16, 0, 0.022, GLW(0xff2b4e, 1.4)); } }
  else if (t === 'antigravedad') { S(0, 0, 0, 0.09, GLW(0xb48aff, 1.8)); Tz(0, 0, 0, 0.16, 0.012, GLW(0xff2b4e, 1.4), Math.PI / 2 + 0.4); Tz(0, 0, 0, 0.2, 0.01, chrome, Math.PI / 2 - 0.5); Cy(0, -0.17, 0, 0.1, 0.03, met); }
  else if (t === 'estrella') { const cols = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff]; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; P.push([new THREE.ConeGeometry(0.06, 0.17, 4), mtx(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0, 0, 0, -a), GLW(cols[i], 2.2)]); } S(0, 0, 0, 0.075, GLW(0xffffff, 2.6)); }
  else B(0, 0, 0, 0.15, 0.15, 0.15, 0x888888);
}
/* ---------- aparatos con aspecto realista: se llevan con las dos manos y apuntan hacia adelante (+Z) ----------
   Cada pieza dice de qué material es: goma, plástico, cromo, metal, vidrio o pintura. Lo que hacen no cambia: no lastiman. */
export const DEVICES = new Set(['hielo', 'vallas', 'portal', 'garfio', 'soplador', 'burbujas', 'aspiradora', 'linterna', 'teletransporte']);
export const isDevice = (it) => !!(it && it.kind === 'g' && DEVICES.has(it.type));
export const DEVICE_TIP = { hielo: [0, 0.025, 0.37], vallas: [0, 0.035, 0.27], portal: [0, 0.035, 0.22], garfio: [0, 0.035, 0.38], soplador: [0, 0.05, 0.43], burbujas: [0, 0.035, 0.2], aspiradora: [0, 0.05, 0.3], linterna: [0, -0.015, 0.21], teletransporte: [0, 0.035, 0.18] };
const RUB = 10, PLA = 11, CHR = 12, MET = 13, GLS = 14, PNT = 15;
const devCache = new Map();
function mergeTagged(list) {
  return mergeGeometries(list.map((it) => {
    const g = prep(it[0], it[1], it[2]);
    if (it[3]) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, it[3], 0); }
    return g;
  }), false);
}
function deviceGeo(t) {
  if (devCache.has(t)) return devCache.get(t);
  const P = [];
  const K = 0x1b1d21, GR = 0x2b3036, CH = 0xd5dade, GM = 0x4a5058, AL = 0x8a9098;
  const RB = (x, y, z, sx, sy, sz, c, k = PLA, r = 0.012, rx = 0, ry = 0, rz = 0) => P.push([new RoundedBoxGeometry(sx, sy, sz, 2, Math.max(0.0008, Math.min(r, sx / 2 - 0.0005, sy / 2 - 0.0005, sz / 2 - 0.0005))), mtx(x, y, z, rx, ry, rz), c, k]);
  const CZ = (x, y, z, rf, rb, len, c, k = MET, seg = 20) => P.push([new THREE.CylinderGeometry(rf, rb, len, seg), mtx(x, y, z, Math.PI / 2), c, k]);
  const CY = (x, y, z, r, len, c, k = MET, seg = 16, r2) => P.push([new THREE.CylinderGeometry(r, r2 ?? r, len, seg), mtx(x, y, z), c, k]);
  const CX = (x, y, z, r, len, c, k = MET, seg = 18) => P.push([new THREE.CylinderGeometry(r, r, len, seg), mtx(x, y, z, 0, 0, -Math.PI / 2), c, k]);
  const TZ = (x, y, z, R, r, c, k = MET, seg = 24) => P.push([new THREE.TorusGeometry(R, r, 8, seg), mtx(x, y, z), c, k]);
  const TX = (x, y, z, R, r, c, k = MET) => P.push([new THREE.TorusGeometry(R, r, 8, 22), mtx(x, y, z, 0, Math.PI / 2, 0), c, k]);
  const SP = (x, y, z, r, c, k = PLA, sx = 1, sy = 1, sz = 1) => P.push([new THREE.SphereGeometry(r, 18, 12), mtx(x, y, z, 0, 0, 0, sx, sy, sz), c, k]);
  const SEG = (a, b, r, c, k = CHR) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); P.push([new THREE.CylinderGeometry(r, r, L, 8), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), c, k]); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  /* empuñadura de goma con ranuras, guardamonte y gatillo */
  const grip = (z = -0.05, c = K, y = 0) => {
    RB(0, y - 0.088, z, 0.036, 0.14, 0.052, c, RUB, 0.014, 0.28);
    for (let i = 0; i < 3; i++) RB(0, y - 0.065 - i * 0.034, z + 0.03 + i * 0.01, 0.034, 0.012, 0.012, GR, RUB, 0.005, 0.28);
    RB(0, y - 0.155, z - 0.018, 0.04, 0.012, 0.058, GR, RUB, 0.005, 0.28);
    P.push([new THREE.TorusGeometry(0.028, 0.0045, 6, 14, Math.PI), mtx(0, y - 0.03, z + 0.06, 0, Math.PI / 2, Math.PI), GM, MET]);
    RB(0, y - 0.034, z + 0.05, 0.008, 0.032, 0.012, CH, CHR, 0.004, 0.35);
  };
  if (t === 'hielo') {
    const W = 0xe9eef2, ICE = GLW(0x8fe9ff, 1.6), LENS = GLW(0xd8f8ff, 2.4);
    RB(0, 0.02, 0.02, 0.07, 0.085, 0.3, W, PLA, 0.02);
    RB(0, -0.013, 0.03, 0.072, 0.03, 0.27, GR, RUB, 0.01);
    RB(0, 0.07, -0.02, 0.026, 0.02, 0.16, GR, PNT, 0.006);
    CZ(0, 0.1, 0.03, 0.025, 0.025, 0.13, ICE, 0, 18);
    for (const z of [-0.04, 0.1]) CZ(0, 0.1, z, 0.031, 0.031, 0.022, CH, CHR);
    for (const z of [0.005, 0.055]) TZ(0, 0.1, z, 0.026, 0.0045, CH, CHR);
    RB(0, 0.083, -0.065, 0.02, 0.012, 0.02, GR, MET, 0.004); RB(0, 0.083, 0.125, 0.02, 0.012, 0.02, GR, MET, 0.004);
    CZ(0, 0.025, 0.24, 0.02, 0.024, 0.18, GM, MET);
    for (let i = 0; i < 6; i++) CZ(0, 0.025, 0.19 + i * 0.022, 0.036, 0.036, 0.007, 0xc9ced4, MET);
    CZ(0, 0.025, 0.345, 0.032, 0.026, 0.035, CH, CHR);
    CZ(0, 0.025, 0.364, 0.022, 0.022, 0.004, LENS, 0);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3; P.push([new THREE.OctahedronGeometry(0.009, 0), mtx(Math.cos(a) * 0.036, 0.025 + Math.sin(a) * 0.036, 0.358, a, 0, a, 1, 1, 2.2), GLW(0xbff4ff, 1.2), GLS]); }
    for (let i = 0; i < 4; i++) RB(-0.0365, 0.03, -0.06 + i * 0.03, 0.004, 0.012, 0.022, i < 3 ? GLW(0x6fe0ff, 1.8) : 0x1d2a30, PLA, 0.002);
    RB(0, 0.021, 0.172, 0.072, 0.087, 0.012, 0x2a7fd6, PNT, 0.004);
    RB(0, 0.02, -0.14, 0.066, 0.08, 0.03, GR, RUB, 0.012);
    RB(0, -0.06, 0.13, 0.03, 0.08, 0.036, GR, RUB, 0.012, -0.12);
    grip(-0.06);
  } else if (t === 'vallas') {
    const O = 0xff7a1a, WT = 0xf4f4f0, Y = 0xffd23f;
    RB(0, 0.03, 0.03, 0.082, 0.11, 0.34, O, PNT, 0.022);
    for (const sx of [-1, 1]) RB(sx * 0.042, 0.02, 0.03, 0.004, 0.06, 0.24, K, RUB, 0.002);
    for (const sx of [-1, 1]) RB(sx * 0.028, 0.1, 0.02, 0.006, 0.04, 0.21, CH, CHR, 0.002);
    for (let i = 0; i < 5; i++) {
      const z = -0.065 + i * 0.042;
      for (const sx of [-1, 1]) RB(sx * 0.018, 0.1, z, 0.005, 0.036, 0.005, WT, PLA, 0.002);
      RB(0, 0.114, z, 0.044, 0.01, 0.006, i % 2 ? O : WT, PNT, 0.002); RB(0, 0.099, z, 0.044, 0.006, 0.006, WT, PLA, 0.002);
    }
    RB(0, 0.035, 0.225, 0.07, 0.072, 0.07, 0x3a3f46, MET, 0.012);
    RB(0, 0.035, 0.262, 0.05, 0.05, 0.008, 0x0b0c0e, RUB, 0.004);
    TZ(0, 0.035, 0.263, 0.03, 0.004, GLW(0xffd23f, 2), 0);
    for (let i = 0; i < 5; i++) RB(-0.03 + i * 0.015, 0.0865, 0.175, 0.012, 0.004, 0.03, i % 2 ? K : Y, PNT, 0.001);
    RB(0, 0.0, -0.17, 0.05, 0.09, 0.08, K, RUB, 0.016);
    RB(0.05, 0.05, -0.02, 0.012, 0.012, 0.04, CH, CHR, 0.004);
    RB(0, -0.04, 0.2, 0.034, 0.05, 0.05, K, RUB, 0.012);
    grip(-0.06);
  } else if (t === 'portal') {
    const WT = 0xf3f5f7, OR = GLW(0xff8a2a, 2.2), BL = GLW(0x3aa8ff, 2.2);
    RB(0, 0.035, 0.0, 0.095, 0.1, 0.26, WT, PLA, 0.035);
    RB(0, -0.005, 0.0, 0.097, 0.03, 0.24, K, RUB, 0.012);
    RB(0, 0.087, -0.02, 0.05, 0.012, 0.12, GR, RUB, 0.005);
    SP(0, 0.11, -0.02, 0.03, GLW(0xe8dcff, 2.2), 0);
    TX(0, 0.11, -0.02, 0.038, 0.0035, CH, CHR); TZ(0, 0.11, -0.02, 0.038, 0.0035, CH, CHR);
    for (const [sx, col] of [[0.028, OR], [-0.028, BL]]) {
      CZ(sx, 0.035, 0.17, 0.02, 0.024, 0.09, CH, CHR);
      CZ(sx, 0.035, 0.217, 0.016, 0.016, 0.005, col, 0);
      for (let i = 0; i < 3; i++) TZ(sx, 0.035, 0.14 + i * 0.022, 0.025, 0.003, GM, MET);
      RB(Math.sign(sx) * 0.048, 0.05, 0.02, 0.004, 0.016, 0.07, col, PLA, 0.002);
    }
    RB(0, -0.07, 0.1, 0.03, 0.07, 0.036, K, RUB, 0.012, -0.15);
    grip(-0.045);
  } else if (t === 'garfio') {
    const OL = 0x55613f, ROPE = 0xc9a46a;
    RB(0, 0.03, 0.0, 0.07, 0.095, 0.3, OL, PNT, 0.016);
    RB(0, -0.005, 0.02, 0.072, 0.025, 0.26, K, RUB, 0.008);
    CZ(0, 0.035, 0.21, 0.026, 0.03, 0.14, 0x3a3f46, MET);
    CZ(0, 0.035, 0.285, 0.031, 0.031, 0.02, CH, CHR);
    CZ(0, 0.035, 0.33, 0.008, 0.008, 0.07, CH, CHR, 10);
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3 + Math.PI / 2, cx = Math.cos(a), cy = Math.sin(a);
      const p0 = V(cx * 0.008, 0.035 + cy * 0.008, 0.36), p1 = V(cx * 0.045, 0.035 + cy * 0.045, 0.35), p2 = V(cx * 0.055, 0.035 + cy * 0.055, 0.32);
      SEG(p0, p1, 0.006, CH); SEG(p1, p2, 0.0055, CH);
      P.push([new THREE.ConeGeometry(0.008, 0.022, 8), new THREE.Matrix4().compose(p2, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), p2.clone().sub(p1).normalize()), V(1, 1, 1)), CH, CHR]);
    }
    CX(0.055, 0.0, 0.03, 0.042, 0.006, GM, MET); CX(0.085, 0.0, 0.03, 0.042, 0.006, GM, MET);
    for (let i = 0; i < 4; i++) TX(0.06 + i * 0.007, 0.0, 0.03, 0.03, 0.006, ROPE, RUB);
    CX(0.07, 0.0, 0.03, 0.012, 0.04, CH, CHR);
    RB(0, 0.09, 0.02, 0.02, 0.026, 0.06, K, RUB, 0.006);
    CZ(0, 0.092, 0.051, 0.008, 0.008, 0.004, GLW(0xff3b3b, 1.6), 0);
    RB(0, -0.06, 0.12, 0.03, 0.08, 0.036, GR, RUB, 0.012, -0.12);
    grip(-0.07);
  } else if (t === 'soplador') {
    const OR = 0xf07a1c, WT = 0xeef0f2;
    RB(0, 0.07, -0.05, 0.12, 0.13, 0.17, OR, PNT, 0.03);
    RB(0, 0.07, -0.05, 0.124, 0.045, 0.13, K, RUB, 0.01);
    for (let i = 0; i < 5; i++) RB(0.062, 0.07, -0.1 + i * 0.022, 0.004, 0.08, 0.009, GR, RUB, 0.002);
    RB(0, 0.0, 0.05, 0.09, 0.05, 0.08, 0xb8862a, GLS, 0.02);
    CY(0, 0.03, 0.06, 0.014, 0.02, K, RUB);
    RB(0, 0.155, -0.05, 0.028, 0.022, 0.13, K, RUB, 0.009);
    for (const z of [-0.105, 0.005]) RB(0, 0.14, z, 0.024, 0.03, 0.02, K, RUB, 0.006);
    RB(-0.066, 0.08, -0.02, 0.012, 0.022, 0.06, K, RUB, 0.006);
    CZ(0, 0.05, 0.12, 0.042, 0.048, 0.08, WT, PLA, 24);
    CZ(0, 0.05, 0.25, 0.038, 0.042, 0.2, WT, PLA, 24);
    TZ(0, 0.05, 0.16, 0.044, 0.006, CH, CHR);
    CZ(0, 0.05, 0.37, 0.032, 0.038, 0.05, WT, PLA, 24);
    RB(0, 0.05, 0.41, 0.078, 0.028, 0.05, K, RUB, 0.01);
    RB(0, 0.05, 0.436, 0.07, 0.016, 0.004, 0x0b0c0e, RUB, 0.002);
    grip(-0.07, K, 0.01);
  } else if (t === 'burbujas') {
    const TE = 0x2ec4c4, PK = 0xd86aa8, RBW = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0xb48aff];
    RB(0, 0.035, 0.0, 0.085, 0.1, 0.24, TE, PLA, 0.032);
    RB(0, 0.035, 0.0, 0.088, 0.03, 0.2, 0xf4f6f8, PLA, 0.012);
    CY(0, -0.055, 0.08, 0.034, 0.08, PK, GLS, 18);
    CY(0, -0.01, 0.08, 0.024, 0.014, K, RUB, 18);
    CZ(0, 0.035, 0.14, 0.04, 0.045, 0.05, K, RUB);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; TZ(Math.cos(a) * 0.05, 0.035 + Math.sin(a) * 0.05, 0.18, 0.017, 0.003, RBW[i], PLA, 16); }
    CZ(0, 0.035, 0.18, 0.013, 0.013, 0.022, CH, CHR);
    for (const [x, y, z, r] of [[0.03, 0.12, 0.17, 0.022], [-0.05, 0.1, 0.2, 0.015], [0.01, 0.15, 0.22, 0.012]]) SP(x, y, z, r, 0xd8f4ff, GLS);
    CZ(0, 0.035, -0.13, 0.045, 0.045, 0.02, K, RUB);
    for (let i = 0; i < 4; i++) RB(0, 0.035, -0.141, 0.08, 0.006, 0.004, GM, MET, 0.001, 0, 0, i * Math.PI / 4);
    grip(-0.03);
  } else if (t === 'aspiradora') {
    const PU = 0x6c4bd8;
    RB(0, 0.06, -0.06, 0.085, 0.1, 0.16, PU, PLA, 0.035);
    CZ(0, 0.06, 0.07, 0.048, 0.048, 0.12, 0x3c4a54, GLS, 24);
    P.push([new THREE.ConeGeometry(0.03, 0.08, 18), mtx(0, 0.06, 0.06, -Math.PI / 2), 0x9aa4ac, MET]);
    for (const z of [0.012, 0.128]) TZ(0, 0.06, z, 0.049, 0.006, AL, MET);
    CZ(0, 0.05, 0.2, 0.022, 0.03, 0.16, K, RUB, 16);
    RB(0, 0.05, 0.29, 0.062, 0.018, 0.03, K, RUB, 0.006);
    RB(0, 0.12, -0.11, 0.028, 0.03, 0.06, K, RUB, 0.01);
    RB(0, -0.06, -0.08, 0.05, 0.05, 0.07, AL, MET, 0.012);
    RB(0, 0.112, -0.02, 0.03, 0.004, 0.012, GLW(0x6ff7ff, 1.6), PLA, 0.001);
    grip(-0.06);
  } else if (t === 'linterna') {
    const AN = 0x3a3f46;
    CZ(0, -0.015, 0.05, 0.02, 0.02, 0.2, AN, MET, 20);
    for (let i = 0; i < 11; i++) TZ(0, -0.015, -0.025 + i * 0.011, 0.0205, 0.0022, GR, MET, 18);
    CZ(0, -0.015, 0.175, 0.034, 0.022, 0.05, AN, MET, 22);
    CZ(0, -0.015, 0.202, 0.034, 0.034, 0.006, CH, CHR, 22);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; RB(Math.cos(a) * 0.031, -0.015 + Math.sin(a) * 0.031, 0.207, 0.01, 0.01, 0.007, AN, MET, 0.002); }
    CZ(0, -0.015, 0.205, 0.029, 0.029, 0.003, GLW(0xfff2c0, 2.6), 0, 22);
    CZ(0, -0.015, -0.058, 0.021, 0.021, 0.016, K, RUB);
    CZ(0, -0.015, -0.068, 0.01, 0.01, 0.008, GR, RUB, 12);
    RB(0.022, -0.015, 0.0, 0.004, 0.01, 0.09, CH, CHR, 0.002);
  } else if (t === 'teletransporte') {
    const DK = 0x2a2d38, VI = GLW(0xc08aff, 2.2);
    RB(0, 0.035, 0.02, 0.06, 0.075, 0.2, DK, PNT, 0.02);
    P.push([new THREE.OctahedronGeometry(0.024, 0), mtx(0, 0.035, 0.155, 0, 0.6, 0, 1, 1, 1.6), VI, 0]);
    for (let i = 0; i < 3; i++) TZ(0, 0.035, 0.13 + i * 0.022, 0.03, 0.004, CH, CHR);
    CY(0.02, 0.095, -0.04, 0.004, 0.06, CH, CHR, 8); SP(0.02, 0.127, -0.04, 0.008, VI, 0);
    RB(0, 0.073, 0.0, 0.04, 0.004, 0.07, 0x0d1a20, GLS, 0.002); RB(0, 0.0755, 0.0, 0.03, 0.002, 0.05, GLW(0xc08aff, 1.0), PLA, 0.001);
    grip(-0.04);
  }
  const g = mergeTagged(P); g.computeBoundingSphere(); devCache.set(t, g); return g;
}
/* dónde está la punta del aparato que tiene en la mano (para los efectos al usarlo) */
export function deviceTip(H, type) {
  if (!H || !H.gun || !H.gun.visible || !DEVICE_TIP[type]) return null;
  H.gun.updateMatrixWorld(true);
  return H.gun.localToWorld(new THREE.Vector3(...DEVICE_TIP[type]));
}
/* armas especiales: diseños propios, hechos con piezas simples */
function specialGeo(t, P, B, C) {
  const met = 0x2a2d31, poly = 0x141517, dark = 0x1c1e21, gold = 0xd4a640, wood = 0x5a3218, chrome = 0xc9ced4;
  const Cr = (x, y, z, r1, r2, len, c, seg = 14) => P.push([new THREE.CylinderGeometry(r1, r2, len, seg), mtx(x, y, z, Math.PI / 2), c]);
  const Cx = (x, y, z, r, len, c, seg = 14) => P.push([new THREE.CylinderGeometry(r, r, len, seg), mtx(x, y, z, 0, 0, Math.PI / 2), c]);
  const Cy = (x, y, z, r, len, c, seg = 10) => P.push([new THREE.CylinderGeometry(r, r, len, seg), mtx(x, y, z), c]);
  const S = (x, y, z, r, c, sx = 1, sy = 1, sz = 1) => P.push([new THREE.SphereGeometry(r, 14, 10), mtx(x, y, z, 0, 0, 0, sx, sy, sz), c]);
  const Tz = (x, y, z, R, r, c) => P.push([new THREE.TorusGeometry(R, r, 6, 20), mtx(x, y, z), c]);
  const Seg = (a, b, r, c) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); const m = new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)); P.push([new THREE.CylinderGeometry(r, r, L, 6), m, c]); };
  const grip = (z = -0.04, c = poly) => B(0, -0.085, z, 0.042, 0.13, 0.055, c, 0.3);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  if (t === 'carmesi') {
    const bone = 0xe6e0d2, red = GLW(0xff1a3c, 2.4);
    B(0, 0.03, 0.04, 0.078, 0.135, 0.5, bone); B(0, 0.108, 0.04, 0.04, 0.02, 0.42, met);
    C(0, 0.065, 0.5, 0.024, 0.48, met); C(0, 0.005, 0.47, 0.022, 0.42, met);
    B(0, 0.035, 0.75, 0.085, 0.11, 0.07, dark); Tz(0, 0.065, 0.79, 0.03, 0.008, red); Tz(0, 0.005, 0.79, 0.028, 0.007, red);
    for (const sx of [-1, 1]) { B(sx * 0.04, 0.035, 0.06, 0.006, 0.05, 0.34, red); B(sx * 0.04, -0.015, 0.06, 0.006, 0.012, 0.3, red); }
    B(0, -0.01, 0.37, 0.072, 0.065, 0.17, dark); B(0, 0.0, -0.3, 0.062, 0.12, 0.26, bone, -0.08); B(0, -0.02, -0.43, 0.066, 0.15, 0.03, dark); grip(-0.06, dark);
    B(0, 0.135, 0.0, 0.03, 0.035, 0.07, dark); S(0, 0.135, 0.04, 0.014, red);
  } else if (t === 'chispa') {
    const red = GLW(0xff2b4e, 1.6);
    C(0, 0.05, 0.22, 0.019, 0.38, gold, 12); Cr(0, 0.05, 0.42, 0.03, 0.022, 0.05, gold); Tz(0, 0.05, 0.445, 0.026, 0.006, red);
    for (const z of [0.08, 0.2, 0.32]) Tz(0, 0.05, z, 0.022, 0.006, gold);
    B(0, 0.02, 0.02, 0.042, 0.07, 0.22, wood); B(0, -0.065, -0.11, 0.04, 0.14, 0.065, wood, -0.55); S(0, -0.13, -0.155, 0.032, gold);
    B(0.026, 0.06, 0.0, 0.012, 0.045, 0.08, gold); B(0, 0.1, -0.035, 0.012, 0.055, 0.016, gold, 0.6); B(0, -0.02, -0.03, 0.006, 0.05, 0.05, gold);
  } else if (t === 'rayo') {
    const glow = GLW(0xb59cff, 2.8), core = GLW(0xffffff, 1.4);
    const pts = [V(0, -0.02, -0.22), V(0.03, 0.02, -0.08), V(-0.025, 0.0, 0.05), V(0.035, 0.05, 0.17), V(-0.02, 0.03, 0.3), V(0.02, 0.07, 0.44)];
    for (let i = 0; i < pts.length - 1; i++) { Seg(pts[i], pts[i + 1], 0.022 - i * 0.002, glow); Seg(pts[i], pts[i + 1], 0.009, core); }
    for (const [a, b] of [[1, V(0.08, 0.04, -0.02)], [3, V(0.09, 0.09, 0.2)], [2, V(-0.08, -0.02, 0.1)]]) Seg(pts[a], b, 0.008, glow);
    B(0, -0.03, -0.04, 0.03, 0.07, 0.07, dark);
  } else if (t === 'trabuco') {
    const bronze = 0x6a4a2a;
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * Math.PI * 2, rr = i === 6 ? 0 : 0.052, x = Math.cos(a) * rr, y = 0.05 + Math.sin(a) * rr;
      C(x, y, 0.38, 0.019, 0.66, bronze, 10); Tz(x, y, 0.71, 0.021, 0.006, GLW(RAINBOW[i], 2.6));
      B(x, y + 0.02, 0.42, 0.004, 0.004, 0.5, GLW(RAINBOW[i], 1.4));
    }
    for (const z of [0.12, 0.36, 0.6]) Tz(0, 0.05, z, 0.078, 0.014, gold);
    B(0, 0.02, -0.02, 0.1, 0.13, 0.24, bronze); B(0, -0.02, -0.33, 0.065, 0.13, 0.34, wood, -0.1); B(0, -0.05, -0.5, 0.07, 0.16, 0.03, gold); grip(-0.08, wood);
    S(0, 0.12, -0.02, 0.025, GLW(0xffffff, 1.6)); for (let i = 0; i < 7; i++) S(Math.cos(i) * 0.04, 0.12 + Math.sin(i * 2) * 0.01, -0.06 + i * 0.012, 0.008, GLW(RAINBOW[i], 2));
  } else if (t === 'minigun') {
    const housing = 0x3a3f44, olive = 0x4a5038, yel = 0xf2c230;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; C(Math.cos(a) * 0.045, 0.02 + Math.sin(a) * 0.045, 0.45, 0.012, 0.72, met, 8); }
    Tz(0, 0.02, 0.78, 0.058, 0.012, met); Tz(0, 0.02, 0.5, 0.058, 0.01, met); C(0, 0.02, 0.45, 0.018, 0.72, dark, 8);
    C(0, 0.02, 0.04, 0.085, 0.3, housing, 16); B(0, 0.0, -0.2, 0.15, 0.17, 0.2, housing);
    B(0, 0.14, 0.0, 0.022, 0.022, 0.32, met); B(0, 0.11, -0.13, 0.02, 0.06, 0.02, met); B(0, 0.11, 0.13, 0.02, 0.06, 0.02, met);
    B(0.11, -0.08, -0.06, 0.08, 0.13, 0.2, olive); for (let i = 0; i < 4; i++) B(0.152, -0.08, -0.13 + i * 0.05, 0.003, 0.11, 0.022, i % 2 ? dark : yel);
    grip(-0.26); B(0, -0.11, 0.17, 0.035, 0.14, 0.04, poly);
  } else if (t === 'misil') {
    const tube = 0x5a6066, band = 0xe0702a, cyan = GLW(0x40e0ff, 2.2);
    C(0, 0.08, 0.15, 0.076, 1.2, tube, 18); Cr(0, 0.08, 0.78, 0.096, 0.077, 0.08, met, 18); Cr(0, 0.08, -0.48, 0.077, 0.096, 0.08, met, 18);
    for (const z of [0.42, -0.2]) Tz(0, 0.08, z, 0.077, 0.008, band);
    B(-0.11, 0.12, 0.0, 0.06, 0.1, 0.16, dark); B(-0.1415, 0.12, 0.0, 0.003, 0.07, 0.12, cyan);
    B(0, 0.19, 0.1, 0.032, 0.045, 0.1, dark); S(0, 0.19, 0.155, 0.016, cyan);
    grip(-0.02); B(0, -0.04, 0.26, 0.036, 0.12, 0.045, poly); B(0, 0.0, -0.3, 0.05, 0.06, 0.13, 0x18191b);
  } else if (t === 'cohetes') {
    const tube = 0x3a3e36, tan = 0x9a8a62;
    C(0, 0.07, 0.1, 0.05, 1.0, tube, 14); C(0, 0.07, 0.05, 0.057, 0.3, wood, 14);
    C(0, 0.07, 0.6, 0.085, 0.14, tan, 16); Cr(0, 0.07, 0.75, 0.012, 0.085, 0.18, tan, 16); Tz(0, 0.07, 0.66, 0.086, 0.006, 0xe0702a);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; B(Math.cos(a) * 0.065, 0.07 + Math.sin(a) * 0.065, 0.5, 0.008, 0.008, 0.08, met); }
    Cr(0, 0.07, -0.43, 0.068, 0.05, 0.08, met); grip(-0.02); B(0, -0.03, 0.22, 0.036, 0.11, 0.045, poly); B(0.06, 0.13, 0.12, 0.03, 0.05, 0.06, dark);
  } else if (t === 'granadas') {
    const or = 0xe0702a;
    C(0, 0.0, 0.05, 0.1, 0.17, met, 12); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; C(Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.05, 0.024, 0.175, dark, 8); }
    C(0, 0.07, 0.4, 0.036, 0.52, met); B(0, 0.07, 0.34, 0.085, 0.085, 0.32, 0x3a3f44); B(0, 0.115, 0.34, 0.06, 0.008, 0.28, or); B(0, -0.04, 0.3, 0.035, 0.11, 0.045, poly);
    B(0, 0.0, -0.3, 0.05, 0.1, 0.28, met); grip(-0.1);
  } else if (t === 'brasa') {
    const or = GLW(0xff6a10, 2.0);
    for (const sx of [-1, 1]) C(sx * 0.021, 0.05, 0.42, 0.021, 0.62, met);
    for (let z = 0.2; z <= 0.64; z += 0.075) Tz(0, 0.05, z, 0.052, 0.009, or);
    B(0, 0.05, 0.42, 0.012, 0.012, 0.6, 0x4a3020); B(0, 0.03, 0.03, 0.065, 0.1, 0.24, met); B(0, -0.02, -0.3, 0.056, 0.12, 0.34, wood, -0.12); grip(-0.06, wood);
    B(0, 0.008, 0.36, 0.06, 0.05, 0.18, wood); S(0, 0.05, 0.74, 0.02, or);
  } else if (t === 'silenciado') {
    const olive = 0x4a5236;
    B(0, 0.03, 0.05, 0.062, 0.11, 0.42, olive); B(0, 0.095, 0.05, 0.035, 0.02, 0.38, poly); B(0, 0.035, 0.38, 0.068, 0.078, 0.26, olive);
    C(0, 0.04, 0.62, 0.016, 0.2, met); C(0, 0.04, 0.86, 0.032, 0.36, 0x1c1e20, 16); C(0, 0.15, 0.06, 0.024, 0.24, poly); B(0, 0.12, 0.06, 0.02, 0.03, 0.05, poly);
    B(0, 0.0, -0.31, 0.05, 0.11, 0.25, poly); grip(); B(0, -0.11, 0.13, 0.04, 0.17, 0.075, olive, 0.25);
  } else if (t === 'tambor') {
    const blue = 0x2f7de1;
    B(0, 0.03, 0.08, 0.078, 0.125, 0.46, 0x1c1d20); B(0, 0.105, 0.08, 0.038, 0.02, 0.42, met); C(0, 0.05, 0.47, 0.026, 0.3, met); B(0, 0.04, 0.6, 0.06, 0.07, 0.05, dark);
    Cx(0, -0.12, 0.1, 0.11, 0.075, met, 18); Cx(0, -0.12, 0.1, 0.085, 0.078, blue, 18); Cx(0, -0.12, 0.1, 0.03, 0.082, dark, 10);
    B(0, 0.03, 0.12, 0.08, 0.018, 0.3, blue); B(0, 0.0, -0.3, 0.055, 0.12, 0.26, 0x1c1d20); grip(-0.08);
  } else if (t === 'cristal') {
    const teal = GLW(0x1fe0c0, 1.1), silver = 0xb8c0c8;
    B(0, 0.03, 0.04, 0.062, 0.115, 0.42, 0x232528); B(0, 0.04, 0.38, 0.072, 0.085, 0.3, silver); C(0, 0.045, 0.64, 0.016, 0.28, met); Tz(0, 0.045, 0.78, 0.022, 0.008, teal);
    const spike = (x, y, z, rx, rz, h) => P.push([new THREE.ConeGeometry(0.014, h, 4), mtx(x, y, z, rx, 0, rz), teal]);
    spike(0, 0.1, 0.3, 0.3, 0, 0.09); spike(0, 0.105, 0.42, 0.25, 0, 0.11); spike(0.04, 0.07, 0.35, 0, -0.9, 0.08); spike(-0.04, 0.07, 0.45, 0, 0.9, 0.08); spike(0.04, 0.05, 0.5, 0.2, -1.1, 0.06); spike(0, 0.09, 0.55, 0.4, 0, 0.07);
    B(0, 0.0, -0.3, 0.05, 0.11, 0.25, 0x232528); grip(); B(0, -0.11, 0.13, 0.04, 0.17, 0.075, 0x232528, 0.25); B(0, 0.12, 0.06, 0.035, 0.04, 0.08, poly);
  } else if (t === 'energia') {
    const white = 0xe9ecef, green = GLW(0x40ff80, 2.0);
    B(0, 0.035, 0.08, 0.07, 0.12, 0.5, white); B(0, 0.035, 0.08, 0.072, 0.03, 0.46, 0x3a3f44); C(0, 0.045, 0.45, 0.03, 0.26, white, 16);
    for (const z of [0.5, 0.56, 0.62]) Tz(0, 0.045, z, 0.033, 0.006, green);
    C(0, -0.02, 0.16, 0.028, 0.14, green, 12); B(0, 0.12, 0.08, 0.04, 0.045, 0.12, 0x3a3f44); S(0, 0.12, 0.145, 0.015, green);
    B(0, 0.01, -0.3, 0.05, 0.1, 0.26, white); grip(-0.06, 0x3a3f44);
  } else if (t === 'ondas') {
    const vio = GLW(0xa070ff, 2.2), body = 0x2e2848;
    C(0, 0.04, 0.05, 0.07, 0.36, body, 16); S(0, 0.04, -0.16, 0.075, met);
    for (const [z, r] of [[0.25, 0.06], [0.31, 0.075], [0.37, 0.09]]) Tz(0, 0.04, z, r, 0.01, vio);
    C(0, 0.04, 0.27, 0.03, 0.12, met); grip(-0.02); B(0, -0.05, 0.15, 0.032, 0.1, 0.04, poly); B(0, 0.11, 0.0, 0.03, 0.03, 0.12, body);
  } else if (t === 'garfio') {
    const yel = 0xf2c230;
    B(0, 0.03, 0.0, 0.075, 0.105, 0.34, yel); B(0, 0.03, 0.0, 0.078, 0.03, 0.3, dark); C(0, 0.04, 0.22, 0.03, 0.12, met);
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + Math.PI / 2, x = Math.cos(a) * 0.035, y = 0.04 + Math.sin(a) * 0.035; Seg(V(x, y, 0.27), V(x * 2.2, y + Math.sin(a) * 0.04, 0.37), 0.009, chrome); Seg(V(x * 2.2, y + Math.sin(a) * 0.04, 0.37), V(x * 1.3, y + Math.sin(a) * 0.015, 0.42), 0.008, chrome); }
    Cx(0, -0.06, 0.1, 0.05, 0.065, dark, 16); Tz(0, -0.06, 0.1, 0.05, 0.006, 0x6a6e72); grip(-0.1);
  } else if (t === 'rayos') {
    const lime = GLW(0x9dff3a, 2.3);
    C(0, 0.04, 0.05, 0.058, 0.16, chrome, 18); for (const z of [0.1, 0.15, 0.2]) Tz(0, 0.04, z, 0.068, 0.012, chrome);
    Cr(0, 0.04, 0.26, 0.014, 0.045, 0.1, chrome); S(0, 0.04, 0.32, 0.022, lime); B(0.059, 0.05, 0.04, 0.004, 0.03, 0.08, lime); B(-0.059, 0.05, 0.04, 0.004, 0.03, 0.08, lime);
    S(0, 0.04, -0.04, 0.06, chrome, 1, 1, 0.8); grip(-0.02, 0x2a2d31); Cy(0, 0.12, -0.02, 0.006, 0.06, chrome); S(0, 0.155, -0.02, 0.012, lime);
  } else if (t === 'propulsor') {
    const or = GLW(0xffa020, 2.4);
    P.push([new THREE.CylinderGeometry(0.022, 0.027, 0.86, 8), mtx(0, 0, 0), 0x2a2d31]);
    for (let i = 0; i < 5; i++) P.push([new THREE.CylinderGeometry(0.029, 0.029, 0.03, 8), mtx(0, -0.3 + i * 0.05, 0), 0x8a5a2a]);
    P.push([BOXG, mtx(0.02, 0.38, 0, 0, 0, 0, 0.36, 0.1, 0.1), 0x55595e]);
    P.push([new THREE.ConeGeometry(0.04, 0.16, 8), mtx(0.27, 0.38, 0, 0, 0, -Math.PI / 2), 0xd8dde2]);
    P.push([new THREE.CylinderGeometry(0.055, 0.045, 0.14, 12), mtx(-0.22, 0.38, 0, 0, 0, Math.PI / 2), 0x3a3f44]);
    P.push([new THREE.CylinderGeometry(0.04, 0.04, 0.012, 12), mtx(-0.296, 0.38, 0, 0, 0, Math.PI / 2), or]);
    P.push([new THREE.ConeGeometry(0.035, 0.14, 10), mtx(-0.37, 0.38, 0, 0, 0, -Math.PI / 2), GLW(0xffd060, 1.4)]);
  } else if (t === 'nunchakus') {
    const red = 0x8a1f1f, cy = GLW(0x4ad8ff, 2.6);
    P.push([new THREE.CylinderGeometry(0.026, 0.028, 0.34, 10), mtx(0, -0.05, 0), 0x18191b]);
    for (let i = 0; i < 4; i++) P.push([new THREE.CylinderGeometry(0.029, 0.029, 0.025, 10), mtx(0, -0.17 + i * 0.08, 0), red]);
    const a0 = V(0, 0.13, 0), a1 = V(0.11, 0.2, 0), a2 = V(0.2, 0.15, 0.02), a3 = V(0.23, 0.08, 0.03);
    Seg(a0, a1, 0.008, cy); Seg(a1, a2, 0.008, cy); Seg(a2, a3, 0.008, cy);
    P.push([new THREE.CylinderGeometry(0.026, 0.028, 0.34, 10), mtx(0.25, -0.09, 0.03, 0, 0, 0.12), 0x18191b]);
    for (let i = 0; i < 4; i++) P.push([new THREE.CylinderGeometry(0.029, 0.029, 0.025, 10), mtx(0.25 + (0.12 - i * 0.08) * 0.12, -0.21 + i * 0.08, 0.03, 0, 0, 0.12), red]);
    S(0, 0.15, 0, 0.018, 0xd4a640); S(0.235, 0.085, 0.03, 0.018, 0xd4a640);
  }
}
export function chestGeos(tier = 0) {
  const ck = 'chest' + tier;
  if (geoCache.has(ck)) return geoCache.get(ck);
  if (tier >= 5) { const r = specialChest(tier); geoCache.set(ck, r); return r; }
  const W = 0xffffff, band = [0x3a3330, 0xc9d2da, 0xe0b040, 0x9a6a18, 0xeafaff][tier], gold = tier >= 3 ? 0xfff2c0 : 0xffc23a;
  const base = mergeColored([
    [BOXG, mtx(0, 0.26, 0, 0, 0, 0, 0.95, 0.52, 0.62), W],
    ...[-0.36, 0, 0.36].map((x) => [BOXG, mtx(x, 0.26, 0, 0, 0, 0, 0.06, 0.54, 0.64), band]),
    [BOXG, mtx(0, 0.02, 0, 0, 0, 0, 0.98, 0.05, 0.65), band],
    [BOXG, mtx(0, 0.44, 0.315, 0, 0, 0, 0.12, 0.14, 0.03), gold],
  ]);
  const lidC = new THREE.CylinderGeometry(0.31, 0.31, 0.95, 16, 1, false, 0, Math.PI);
  const lid = mergeColored([
    [lidC, mtx(0, 0, 0.31, 0, 0, Math.PI / 2, 0.55, 1, 1), W],
    ...[-0.36, 0, 0.36].map((x) => [new THREE.CylinderGeometry(0.32, 0.32, 0.06, 16, 1, false, 0, Math.PI), mtx(x, 0, 0.31, 0, 0, Math.PI / 2, 0.57, 1, 1), band]),
  ]);
  for (const g of [base, lid]) worldUV(g, 1.6);
  const r = { base, lid }; geoCache.set(ck, r); return r;
}

/* cofre SECRETO (5) y cofre ??? (6) */
function specialChest(tier) {
  const dark = tier === 5 ? 0x2a1c20 : 0x1a1822, gold = 0xd4a640;
  const bandC = (i) => (tier === 5 ? GLW(0xff1a3c, 2.2) : GLW(RAINBOW[(i * 2) % RAINBOW.length], 2.4));
  const parts = [
    [BOXG, mtx(0, 0.27, 0, 0, 0, 0, 0.98, 0.54, 0.64), dark],
    ...[-0.38, -0.13, 0.13, 0.38].map((x, i) => [BOXG, mtx(x, 0.27, 0, 0, 0, 0, 0.035, 0.56, 0.66), bandC(i)]),
    [BOXG, mtx(0, 0.02, 0, 0, 0, 0, 1.02, 0.05, 0.68), gold], [BOXG, mtx(0, 0.52, 0, 0, 0, 0, 1.0, 0.03, 0.66), gold],
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [BOXG, mtx(sx * 0.48, 0.27, sz * 0.31, 0, 0, 0, 0.07, 0.6, 0.07), gold]),
    [BOXG, mtx(0, 0.42, 0.325, 0, 0, 0, 0.16, 0.18, 0.03), gold], [new THREE.SphereGeometry(0.04, 12, 8), mtx(0, 0.42, 0.345), tier === 5 ? GLW(0xff1a3c, 3) : GLW(0xffffff, 2.5)],
  ];
  if (tier === 6) {
    const q = [[-0.06, 0.32], [-0.06, 0.38], [0.0, 0.42], [0.07, 0.38], [0.07, 0.32], [0.0, 0.26], [0.0, 0.2]];
    for (let i = 0; i < q.length - 1; i++) { const a = new THREE.Vector3(q[i][0] * 1.6, q[i][1] - 0.02, 0.335), b = new THREE.Vector3(q[i + 1][0] * 1.6, q[i + 1][1] - 0.02, 0.335), d = b.clone().sub(a), L = d.length(); parts.push([new THREE.CylinderGeometry(0.012, 0.012, L, 6), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), GLW(0xffffff, 2.6)]); }
    parts.push([new THREE.SphereGeometry(0.016, 8, 6), mtx(0, 0.1, 0.335), GLW(0xffffff, 2.6)]);
  }
  const base = mergeColored(parts);
  const lidC = new THREE.CylinderGeometry(0.32, 0.32, 0.98, 18, 1, false, 0, Math.PI);
  const lid = mergeColored([
    [lidC, mtx(0, 0, 0.32, 0, 0, Math.PI / 2, 0.55, 1, 1), dark],
    ...[-0.38, -0.13, 0.13, 0.38].map((x, i) => [new THREE.CylinderGeometry(0.33, 0.33, 0.035, 18, 1, false, 0, Math.PI), mtx(x, 0, 0.32, 0, 0, Math.PI / 2, 0.57, 1, 1), bandC(i + 1)]),
    ...[-0.49, 0.49].map((x) => [new THREE.CylinderGeometry(0.335, 0.335, 0.04, 18, 1, false, 0, Math.PI), mtx(x, 0, 0.32, 0, 0, Math.PI / 2, 0.58, 1, 1), gold]),
  ]);
  for (const g of [base, lid]) worldUV(g, 1.6);
  return { base, lid };
}

/* ---------- íconos del inventario: render de los modelos reales ---------- */
export function makeIcons(specs) {
  const W = 320, H = 200, out = {};
  let rt, buf, float = true;
  try { rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }); buf = new Float32Array(W * H * 4); }
  catch (e) { float = false; }
  if (!float) { rt = new THREE.WebGLRenderTarget(W, H); buf = new Uint8Array(W * H * 4); }
  const sc = new THREE.Scene(); sc.environment = scene.environment; sc.environmentIntensity = 0.9;
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(1.5, 2.5, 3); sc.add(key);
  const rim = new THREE.DirectionalLight(0xcfe8ff, 2.2); rim.position.set(-2, 1.5, -2.5); sc.add(rim);
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.01, 100);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'); const img = cx.createImageData(W, H);
  const small = document.createElement('canvas'); small.width = W / 2; small.height = H / 2; const sx = small.getContext('2d');
  const aces = (x) => clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1);
  const srgb = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const prevRT = renderer.getRenderTarget(), prevCol = new THREE.Color(); renderer.getClearColor(prevCol); const prevA = renderer.getClearAlpha();
  const box = new THREE.Box3(), ctr = new THREE.Vector3(), size = new THREE.Vector3();
  for (const sp of specs) {
    const obj = sp.obj || new THREE.Mesh(itemGeo(sp.item), sp.mat || M.weapon);
    const holder = new THREE.Group(); holder.add(obj); sc.add(holder);
    holder.rotation.set(sp.rx || 0, sp.ry ?? -Math.PI / 2, sp.rz || 0); holder.updateMatrixWorld(true);
    if (sp.pre) { sp.pre(); holder.updateMatrixWorld(true); }
    if (sp.box) box.copy(sp.box); else { box.setFromObject(holder, true); if (sp.pad) { box.getCenter(ctr); box.getSize(size); size.x *= sp.pad[0]; size.y *= sp.pad[1]; size.z *= sp.pad[0]; box.setFromCenterAndSize(ctr, size); } if (sp.keep) sp.keep.copy(box); }
    box.getCenter(ctr); box.getSize(size);
    const fit = Math.max(size.y / (2 * Math.tan(THREE.MathUtils.degToRad(12))), size.x / (2 * Math.tan(THREE.MathUtils.degToRad(12)) * (W / H)), size.z * 0.5);
    cam.position.set(ctr.x, ctr.y, ctr.z + fit * 1.12 + size.z * 0.5); cam.lookAt(ctr);
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(sc, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf);
    const d = img.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const si = ((H - 1 - y) * W + x) * 4, di = (y * W + x) * 4, k = float ? 1 : 1 / 255;
      const a = clamp(buf[si + 3] * k, 0, 1);
      for (let c = 0; c < 3; c++) { const v = buf[si + c] * k / Math.max(a, 1e-4); d[di + c] = srgb(aces(v * 1.15)) * 255; }
      d[di + 3] = a * 255;
    }
    cx.putImageData(img, 0, 0); sx.clearRect(0, 0, W / 2, H / 2); sx.drawImage(cv, 0, 0, W / 2, H / 2);
    out[sp.key] = small.toDataURL('image/png');
    sc.remove(holder);
  }
  renderer.setRenderTarget(prevRT); renderer.setClearColor(prevCol, prevA); rt.dispose();
  return out;
}
/* libera la ropa y accesorios (geometrías propias) de un humanoide que ya no se usa */
export function disposeExtras(H) {
  const kill = (o) => o && o.traverse((q) => { if (q.geometry) q.geometry.dispose(); });
  if (H.fit) H.fit.forEach(kill); kill(H.accG);
}
/* cuadros de un baile para la tienda de emotes */
export function emoteFrames(H, id, dur, n = 12) {
  const keep = new THREE.Box3(), specs = [];
  for (let i = 0; i < n; i++) {
    const age = 0.25 + (i / n) * Math.min(dur, 3.2);
    specs.push({ key: 'f' + i, obj: H.root, ry: 0.3, pad: i === 0 ? [1.9, 1.25] : null, keep: i === 0 ? keep : null, box: i === 0 ? null : keep,
      pre: () => { H.body.rotation.set(0, 0, 0); H.body.position.set(0, 0, 0); poseHumanoid(H, { dt: 1 / 30, near: true, dist: 4, state: 'ground', speed: 0, t: age, idle: true, emote: { id, age } }); } });
  }
  const I = makeIcons(specs);
  return specs.map((s) => I[s.key]);
}
export function ecoFigure() {
  if (!HUM.ready) return null;
  const H = makeHumanoid({ female: false, glider: 0x46f2e2 }, true);
  H.mixer.update(0.5); H.glider.visible = false; H.gun.visible = false; H.tool.visible = false;
  return H.root;
}

/* ---------- dirigible ---------- */
export function makeBlimp() {
  const g = new THREE.Group();
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024; const x = cv.getContext('2d');
  const paint = (logo) => {
    x.fillStyle = '#eeece6'; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 1024; i += 64) { x.fillStyle = 'rgba(0,0,0,.035)'; x.fillRect(0, i, 1024, 2); }
    for (const [v, c] of [[150, '#d8342c'], [178, '#f2b51c'], [846, '#f2b51c'], [874, '#d8342c']]) { x.fillStyle = c; x.fillRect(0, v, 1024, 22); }
    if (!logo) return;
    const LW = 250, LH = 214;
    for (const [u, rot] of [[512, Math.PI / 2], [0, -Math.PI / 2], [1024, -Math.PI / 2]]) { x.save(); x.translate(u, 512); x.rotate(rot); x.drawImage(logo, -LW / 2, -LH / 2, LW, LH); x.restore(); }
  };
  paint(null);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = ANISO;
  const img = new Image(); img.onload = () => { paint(img); tex.needsUpdate = true; }; img.src = 'logo.png';
  const env = new THREE.SphereGeometry(1, 48, 28); env.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(env, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 })); body.scale.set(5.6, 5.6, 17); body.castShadow = true; g.add(body);
  const gm = new THREE.MeshStandardMaterial({ color: 0x24364a, roughness: 0.4, metalness: 0.5 });
  const gond = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 5, 6, 16), gm); gond.rotation.x = Math.PI / 2; gond.position.y = -6.1; gond.scale.set(1, 1, 0.8); g.add(gond);
  const win = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.5, 5.2), M.glass); win.position.y = -5.9; g.add(win);
  const fm = new THREE.MeshStandardMaterial({ color: 0xd64a3a, roughness: 0.5 });
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.6, 4), fm); f.position.set(0, 0, -14.5); f.geometry.translate(0, 3.4, 0); f.rotation.z = i * Math.PI / 2; g.add(f); }
  const props = [];
  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.4, 4, 12), gm); pod.rotation.x = Math.PI / 2; pod.position.set(sx * 2.6, -5.4, -1); g.add(pod);
    const pr = new THREE.Group(); pr.position.set(sx * 2.6, -5.4, -2.1); g.add(pr); props.push(pr);
    for (let b = 0; b < 3; b++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.7, 0.05), M.chrome); bl.rotation.z = (b / 3) * Math.PI * 2; pr.add(bl); }
  }
  g.userData.props = props;
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

/* ---------- tormenta ---------- */
export const storm = (() => {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shaderTime },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv; varying float vY; void main(){ vUv = uv; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vY;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n3(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  float a = vUv.x * 6.2831853;
  vec3 p = vec3(cos(a) * 9.0, vY * 0.035 - uTime * 0.35, sin(a) * 9.0);
  float m = fb(p + vec3(uTime * 0.12, 0.0, 0.0)) * 0.7 + fb(p * 2.2 - vec3(0.0, uTime * 0.6, 0.0)) * 0.3;
  float bolt = step(0.985, n3(vec3(a * 6.0, floor(uTime * 7.0), 1.0))) * step(0.6, m);
  vec3 c = mix(vec3(0.16, 0.04, 0.32), vec3(0.62, 0.3, 0.95), smoothstep(0.35, 0.8, m)) + bolt * vec3(0.8, 0.7, 1.0);
  float al = (0.38 + 0.45 * smoothstep(0.3, 0.85, m)) * smoothstep(-60.0, 10.0, vY);
  gl_FragColor = vec4(c, al);
}`,
  });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 420, 96, 1, true), mat);
  mesh.visible = false; mesh.renderOrder = 5; scene.add(mesh);
  return { mesh, set(cx, cz, r, vis) { mesh.visible = vis && r < 430; mesh.scale.set(Math.max(0.01, r), 1, Math.max(0.01, r)); mesh.position.set(cx, 90, cz); } };
})();
let stormFog = 0;
export function setStormFog(k) { stormFog = k; }

/* ---------- efectos: trazadoras, chispas, humo, fogonazos ---------- */
export const fx = (() => {
  const tubes = [];
  const TUBE = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); TUBE.translate(0, 0.5, 0);
  for (let i = 0; i < 110; i++) { const m = new THREE.Mesh(TUBE, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; scene.add(m); tubes.push({ m, t: 0 }); }
  let ti = 0;
  const N = 600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N), maxLife = new Float32Array(N), grav = new Float32Array(N);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); pg.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const pm = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, uPR: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uPR; varying vec3 vC; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uPR * 320.0 / max(0.5, -mv.z); vC = aColor; vA = aAlpha; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.a, t.a * vA); if (vA <= 0.0) discard; }',
  });
  const points = new THREE.Points(pg, pm); points.frustumCulled = false; scene.add(points);
  let pi = 0;
  const puffs = [];
  let qi = 0;
  const lights = [new THREE.PointLight(0xffc070, 0, 9, 2), new THREE.PointLight(0xffc070, 0, 9, 2)]; const lt = [0, 0]; let li = 0;
  lights.forEach((l) => scene.add(l));
  const bigL = new THREE.PointLight(0xffb060, 0, 40, 1.6); scene.add(bigL); let bigT = 0, bigT0 = 1, bigI = 0;
  const fballs = [], rings = []; let fi = 0, ri = 0;
  const RINGG = new THREE.RingGeometry(0.82, 1, 48); RINGG.rotateX(-Math.PI / 2);
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(RINGG, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.visible = false; scene.add(m); rings.push({ m, t: 0, life: 1, r: 1 }); }
  const tube = (a, b, color, w, life) => { const T2 = tubes[ti++ % tubes.length]; _v.subVectors(b, a); const len = _v.length(); if (len < 0.05) return; T2.m.position.copy(a); T2.m.scale.set(w, len, w); T2.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v.divideScalar(len)); T2.m.material.color.setHex(color); T2.m.material.opacity = 1; T2.m.visible = true; T2.t = life; T2.life = life; };
  return {
    init() {
      pm.uniforms.map.value = T.soft;
      for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.smoke, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; scene.add(s); puffs.push({ s, t: 0, life: 1, grow: 1, vy: 0 }); }
      for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.flash, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.visible = false; scene.add(s); puffs.push({ s, t: 0, life: 0.05, grow: 0, vy: 0, flash: true }); }
      for (let i = 0; i < 8; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.soft, color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.visible = false; scene.add(s); fballs.push({ s, t: 0, life: 0.3, r: 1 }); }
    },
    tracer(a, b, color = 0xffe9a8) {
      const T2 = tubes[ti++ % tubes.length]; _v.subVectors(b, a); const len = _v.length(); if (len < 0.3) return;
      T2.m.position.copy(a); T2.m.scale.set(0.018, len, 0.018); T2.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v.divideScalar(len));
      T2.m.material.color.setHex(color); T2.m.material.opacity = 1; T2.m.visible = true; T2.t = 0.06; T2.life = 0.06;
    },
    beam(a, b, color = 0x56ff8e, w = 0.04, life = 0.12) { tube(a, b, color, w, life); tube(a, b, 0xffffff, w * 0.35, life * 0.7); },
    bolt(a, b, color = 0xc8b0ff) {
      const n = 12; let prev = a.clone();
      for (let i = 1; i <= n; i++) {
        const k = i / n, q = new THREE.Vector3().lerpVectors(a, b, k), j = i === n ? 0 : (1 - Math.abs(k - 0.5) * 1.4) * 3.2;
        q.x += (Math.random() - 0.5) * j; q.z += (Math.random() - 0.5) * j;
        tube(prev, q, color, 0.32, 0.32); tube(prev, q, 0xffffff, 0.1, 0.26);
        if (i > 3 && i < n - 1 && Math.random() < 0.35) { const br = q.clone().add(new THREE.Vector3((Math.random() - 0.5) * 9, -Math.random() * 6, (Math.random() - 0.5) * 9)); tube(q, br, color, 0.12, 0.2); }
        prev = q;
      }
      bigL.color.setHex(0xd8c8ff); bigL.position.copy(b).add(new THREE.Vector3(0, 6, 0)); bigL.distance = 90; bigI = 220; bigT = bigT0 = 0.35;
      this.sparks(b, 40, color, 9, 0.16, 6, 0.6);
    },
    ring(p, r, color = 0xffffff, life = 0.4, grow = false) {
      const R2 = rings[ri++ % rings.length]; R2.m.position.copy(p); R2.m.material.color.setHex(color); R2.m.material.opacity = 1; R2.m.visible = true; R2.t = 0; R2.life = life; R2.r = r; R2.grow = grow; R2.m.scale.setScalar(grow ? r * 0.2 : r);
    },
    boom(p, r, color = 0xffa040, kind = 'big') {
      const k = kind === 'small' ? 0.6 : 1;
      if (kind !== 'wave') {
        for (let i = 0; i < (kind === 'small' ? 1 : 3); i++) { const F = fballs[fi++ % fballs.length]; if (!F) break; F.s.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * r * 0.3, Math.random() * r * 0.2, (Math.random() - 0.5) * r * 0.3)); F.s.material.color.setHex(i === 0 ? 0xfff0c0 : color); F.s.visible = true; F.t = 0; F.life = 0.32 + i * 0.1; F.r = r * k * (1.5 - i * 0.25); }
        for (let i = 0; i < (kind === 'small' ? 2 : 5); i++) this.puff(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * r * 0.6, Math.random() * r * 0.3, (Math.random() - 0.5) * r * 0.6)), 0x4a4642, r * k * 1.1, 1.6, 1.2, 0.6);
        this.sparks(p, kind === 'small' ? 14 : 36, color, 12 * k, 0.14, 9, 0.7);
      } else this.sparks(p, 40, color, 10, 0.16, 0, 0.45);
      this.ring(new THREE.Vector3(p.x, p.y + 0.15, p.z), r * (kind === 'wave' ? 1.3 : 1.1), kind === 'wave' ? color : 0xffd8a0, kind === 'small' ? 0.25 : 0.4, true);
      bigL.color.setHex(color); bigL.position.copy(p).add(new THREE.Vector3(0, 1.5, 0)); bigL.distance = r * 7; bigI = kind === 'small' ? 50 : 140; bigT = bigT0 = 0.3;
    },
    sparks(p, n, color = 0xffb050, speed = 5, sz = 0.12, g = 9, lifeT = 0.4) {
      _c.setHex(color);
      for (let i = 0; i < n; i++) {
        const k = pi++ % N; pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
        _v.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
        vel[k * 3] = _v.x; vel[k * 3 + 1] = _v.y; vel[k * 3 + 2] = _v.z;
        col[k * 3] = _c.r * 3; col[k * 3 + 1] = _c.g * 3; col[k * 3 + 2] = _c.b * 3;
        size[k] = sz * (0.6 + Math.random() * 0.8); maxLife[k] = life[k] = lifeT * (0.6 + Math.random() * 0.8); grav[k] = g; alpha[k] = 1;
      }
    },
    puff(p, color = 0xd8d0c0, size = 1, life = 0.9, vy = 0.6, opacity = 0.55) {
      for (let tries = 0; tries < puffs.length; tries++) {
        const P = puffs[qi++ % puffs.length]; if (P.flash || P.s.visible) continue;
        P.s.position.copy(p); P.s.material.color.setHex(color); P.s.material.opacity = opacity; P.s.material.rotation = Math.random() * 6.28; P.s.scale.setScalar(size * 0.5);
        P.s.visible = true; P.t = 0; P.life = life; P.grow = size; P.vy = vy; P.op = opacity; return;
      }
    },
    muzzle(p, size = 0.5) {
      const P = puffs.find((q) => q.flash && !q.s.visible) || puffs.find((q) => q.flash);
      if (P) { P.s.position.copy(p); P.s.scale.setScalar(size * (0.8 + Math.random() * 0.4)); P.s.material.rotation = Math.random() * 6.28; P.s.material.opacity = 1; P.s.visible = true; P.t = 0; }
      const L = lights[li]; L.position.copy(p); L.intensity = 14; lt[li] = 0.05; li = (li + 1) % 2;
    },
    update(dt) {
      for (const T2 of tubes) if (T2.m.visible) { T2.t -= dt; T2.m.material.opacity = Math.max(0, T2.t / (T2.life || 0.06)); if (T2.t <= 0) T2.m.visible = false; }
      for (const F of fballs) if (F.s.visible) { F.t += dt; const k = F.t / F.life; if (k >= 1) { F.s.visible = false; continue; } F.s.scale.setScalar(F.r * (0.35 + Math.sqrt(k) * 0.9)); F.s.material.opacity = (1 - k) * (1 - k); }
      for (const R2 of rings) if (R2.m.visible) { R2.t += dt; const k = R2.t / R2.life; if (k >= 1) { R2.m.visible = false; continue; } if (R2.grow) R2.m.scale.setScalar(R2.r * (0.2 + k * 1.1)); R2.m.material.opacity = 1 - k; }
      if (bigT > 0) { bigT -= dt; bigL.intensity = bigI * Math.max(0, bigT / bigT0); if (bigT <= 0) bigL.intensity = 0; }
      for (let k = 0; k < N; k++) {
        if (life[k] <= 0) { if (alpha[k] !== 0) alpha[k] = 0; continue; }
        life[k] -= dt; vel[k * 3 + 1] -= grav[k] * dt;
        pos[k * 3] += vel[k * 3] * dt; pos[k * 3 + 1] += vel[k * 3 + 1] * dt; pos[k * 3 + 2] += vel[k * 3 + 2] * dt;
        alpha[k] = Math.max(0, life[k] / maxLife[k]);
      }
      pg.attributes.position.needsUpdate = true; pg.attributes.aAlpha.needsUpdate = true; pg.attributes.aColor.needsUpdate = true; pg.attributes.aSize.needsUpdate = true;
      for (const P of puffs) {
        if (!P.s.visible) continue;
        P.t += dt; const k = P.t / P.life;
        if (k >= 1) { P.s.visible = false; continue; }
        if (P.flash) { P.s.material.opacity = 1 - k; continue; }
        P.s.scale.setScalar(P.grow * (0.5 + k * 1.2)); P.s.position.y += P.vy * dt; P.s.material.opacity = P.op * (1 - k) * Math.min(1, k * 6);
      }
      for (let i = 0; i < 2; i++) { if (lt[i] > 0) { lt[i] -= dt; if (lt[i] <= 0) lights[i].intensity = 0; } }
    },
    setPR(pr) { pm.uniforms.uPR.value = pr; },
    noAO: () => [points, ...tubes.map((t) => t.m), ...puffs.map((p) => p.s), ...fballs.map((f) => f.s), ...rings.map((r) => r.m)],
  };
})();

/* ---------- calidad y posprocesado ---------- */
export const QUALITY = {
  alta: { name: 'Alta', pr: Math.min(window.devicePixelRatio || 1, 1.5), shadow: 4096, shadowExt: 95, grass: 82000, patch: 100, water: 'hq', ao: true, bloom: false, msaa: 4, lod: 330, fog: 0.00078, farK: 1.35 },
  media: { name: 'Media', pr: Math.min(window.devicePixelRatio || 1, 1.0), shadow: 2048, shadowExt: 70, grass: 30000, patch: 76, water: 'lq', ao: false, bloom: false, msaa: 4, lod: 240, fog: 0.0009, farK: 1.15 },
  baja: { name: 'Baja', pr: Math.min(window.devicePixelRatio || 1, 0.8), shadow: 1024, shadowExt: 52, grass: 8000, patch: 52, water: 'lq', ao: false, bloom: false, msaa: 0, lod: 160, fog: 0.00105, farK: 0.9 },
};
export let Q = QUALITY.alta, qName = 'alta';
let composer = null, aoPass = null;
function buildComposer() {
  if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); }
  const rt = new THREE.WebGLRenderTarget(innerWidth * Q.pr, innerHeight * Q.pr, { type: THREE.HalfFloatType, samples: Q.msaa });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(Q.pr); composer.setSize(innerWidth, innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  aoPass = null;
  if (Q.ao) {
    aoPass = new GTAOPass(scene, camera, innerWidth, innerHeight);
    aoPass.blendIntensity = 0.85;
    aoPass.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 });
    const hide = () => [grass.mesh, waterMesh, storm.mesh, sky, ...fx.noAO(), ...extraNoAO].filter(Boolean);
    const ov = aoPass._overrideVisibility.bind(aoPass), rv = aoPass._restoreVisibility.bind(aoPass), saved = [];
    aoPass._overrideVisibility = () => {
      ov();
      for (const o of hide()) { saved.push([o, o.visible]); o.visible = false; }
      scene.traverseVisible((o) => { if (o.isSprite || (o.isMesh && o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) saved.push([o, true]); });
      for (const [o] of saved) o.visible = false;
    };
    aoPass._restoreVisibility = () => { rv(); for (const [o, v] of saved) o.visible = v; saved.length = 0; };
    composer.addPass(aoPass);
  }
  if (Q.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.4, 2.2));
  composer.addPass(new OutputPass());
  gradePass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uT2: { value: 0 }, uHeat: { value: 0 }, uVig: { value: 0.32 }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uSat: { value: 1.1 }, uCon: { value: 1.06 }, uGrain: { value: Q.name === 'Baja' ? 0 : 0.022 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uT2, uHeat, uVig, uGrain, uSat, uCon; uniform vec3 uGain, uLift; varying vec2 vUv;
void main(){
  vec2 uv = vUv;
  if (uHeat > 0.001) { float k = uHeat * (1.0 - smoothstep(0.05, 0.75, vUv.y)); uv += vec2(sin(vUv.y * 95.0 + uT2 * 5.0) + sin(vUv.y * 41.0 - uT2 * 3.1) * 0.6, cos(vUv.x * 63.0 + uT2 * 4.2)) * 0.0021 * k; }
  vec3 c = texture2D(tDiffuse, uv).rgb;
  c += vec3(0.05, 0.012, -0.02) * uHeat;
  c *= uGain;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += uLift * (1.0 - smoothstep(0.0, 0.45, l));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uCon + 0.5;
  c += vec3(0.014, 0.006, -0.012) * smoothstep(0.45, 1.0, l) + vec3(-0.008, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.35, l));
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.82); float vg = smoothstep(0.18, 0.62, length(q) * 1.15); c *= 1.0 - uVig * vg * vg * 1.25;
  float g = fract(sin(dot(vUv * vec2(12.9898, 78.233) + uTime, vec2(1.0, 1.7))) * 43758.5453) - 0.5;
  c += g * uGrain;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  });
  composer.addPass(gradePass);
  gradeCut = true;
}
let gradePass = null, heatK = 0;
export function setHeat(k) { heatK = Math.max(0, Math.min(1, k)); }
/* corrección de color por modo: ganancia, tinte de sombras, saturación, contraste y viñeta */
const GRADES = {
  lobby: { gain: [1.02, 1.0, 0.97], lift: [0.0, 0.004, 0.012], sat: 1.08, con: 1.04, vig: 0.34 },
  br: { gain: [1.0, 1.0, 0.99], lift: [-0.004, 0.0, 0.012], sat: 1.1, con: 1.06, vig: 0.36 },
  esc: { gain: [0.93, 0.985, 1.07], lift: [-0.006, 0.006, 0.03], sat: 0.94, con: 1.08, vig: 0.5 },
  carrera: { gain: [1.01, 1.01, 1.0], lift: [0.0, 0.0, 0.01], sat: 1.2, con: 1.08, vig: 0.26 },
  tesoro: { gain: [1.05, 1.015, 0.92], lift: [0.012, 0.006, -0.004], sat: 1.14, con: 1.05, vig: 0.38 },
  lava: { gain: [1.09, 0.97, 0.86], lift: [0.03, 0.004, -0.012], sat: 1.06, con: 1.1, vig: 0.48 },
};
let gradeTo = GRADES.lobby, gradeCut = true;
export function setGrade(name, instant = false) { gradeTo = GRADES[name] || GRADES.br; if (instant) gradeCut = true; }
function stepGrade(dt) {
  const U = gradePass.uniforms, k = gradeCut ? 1 : 1 - Math.exp(-dt * 1.6), G = gradeTo; gradeCut = false;
  U.uGain.value.x += (G.gain[0] - U.uGain.value.x) * k; U.uGain.value.y += (G.gain[1] - U.uGain.value.y) * k; U.uGain.value.z += (G.gain[2] - U.uGain.value.z) * k;
  U.uLift.value.x += (G.lift[0] - U.uLift.value.x) * k; U.uLift.value.y += (G.lift[1] - U.uLift.value.y) * k; U.uLift.value.z += (G.lift[2] - U.uLift.value.z) * k;
  U.uSat.value += (G.sat - U.uSat.value) * k; U.uCon.value += (G.con - U.uCon.value) * k; U.uVig.value += (G.vig - U.uVig.value) * k;
}
const extraNoAO = [];
export function setNoAO(list) { extraNoAO.length = 0; extraNoAO.push(...list); }
let shadowExt = 60;
export function shadowExtent(e) {
  if (Math.abs(e - shadowExt) < 0.5) return;
  shadowExt = e; const c = sun.shadow.camera; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.far = 400 + e * 2; c.updateProjectionMatrix();
  sun.shadow.normalBias = 0.045 * (e / 60);
}
export function applyQuality(name) {
  qName = QUALITY[name] ? name : 'alta'; Q = QUALITY[qName];
  renderer.setPixelRatio(Q.pr); renderer.setSize(innerWidth, innerHeight);
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  if (grass.mesh) { grass.mesh.geometry.instanceCount = Q.grass; grass.U.uPatch.value = Q.patch; }
  if (flowers.mesh) flowers.mesh.geometry.instanceCount = Math.floor(Q.grass * 0.12);
  fx.setPR(Q.pr);
  buildComposer();
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(innerWidth, innerHeight);
});

/* ---------- arranque y render ---------- */
export async function init(progress) {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const total = TEX_STEPS.length + 4;
  let n = 0;
  for (const [k, f] of TEX_STEPS) { await tick(); const r = f(); if (r && (r.map || r.nmap)) T[k] = r; progress(++n / total); }
  makeMaterials(); fx.init();
  try { await loadHumans(); } catch (e) { console.warn('ECO: no se pudieron cargar los modelos humanos, se usan maniquíes', e); }
  await tick(); makeSky(); progress(++n / total);
  await tick(); makeTerrain(); progress(++n / total);
  await tick(); makeGrass(); makeFlowers(); makeWater(); makeHorizon(); progress(++n / total);
  applyQuality('alta'); progress(++n / total);
}
export function render(dt, time, playerPos) {
  shaderTime.value = time;
  if (sky) sky.material.uniforms.time.value = time;
  if (grass.U) grass.U.uCam.value.copy(camera.position);
  scene.fog.color.copy(FOG_BASE).lerp(FOG_STORM, stormFog);
  scene.fog.density = lerp(Q.fog, 0.012, stormFog);
  if (playerPos) followSun(playerPos);
  if (gradePass) { gradePass.uniforms.uTime.value = (time * 7.13) % 100; gradePass.uniforms.uT2.value = time % 1000; gradePass.uniforms.uHeat.value = heatK; stepGrade(Math.min(dt, 0.1)); }
  const cp = camera.position;
  for (const m of farCull) { const bs = m.geometry.boundingSphere; m.visible = cp.distanceTo(bs.center) - bs.radius < m.userData.far * Q.farK; }
  impU.uLod.value = Q.lod;
  for (const m of lodCull) m.visible = Math.hypot(cp.x - m.userData.cx, cp.z - m.userData.cz) < Q.lod;
  composer.render(dt);
}
export const rnd = rng;
