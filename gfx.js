/* =========================================================
   ECO — motor gráfico realista
   Texturas procedurales, materiales PBR, cielo físico con nubes,
   agua con reflejos, pasto 3D con viento, vegetación, edificios,
   personajes articulados, efectos y posprocesado.
   ========================================================= */
import * as THREE from 'three';
import { loadLitoral, addLitoral, updateLitoral, litoralGroup } from './litoral.js';
import { buildCourse } from './eco-course-room.js';
import { makeBanana } from './bananin.js';
import { nuevasPartes, NUEVOS_DEV, NUEVOS_TOOL, NUEVOS_TIP, NUEVOS_HOLD, vidrioPartes, cartaSueltaPartes, bolaPartes, helicePartes, redVolandoPartes, redJaulaPartes, PALOS } from './objetos.js';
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
import { WORLD, WORLD_KIND, terrainH, terrainNormalY, splatAt, fbm2, clamp, lerp, smooth } from './terrain.js';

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
  const ty = Math.round(p.y * 2) / 2;
  sun.target.position.set(tx, ty, tz);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 240);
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
    // Oscurecer las bases de los lotes sin llamadas por edificio o árbol.
    const height = bb.max.y - bb.min.y;
    if (height > 0.42 && (this.material === M.plaster || this.material === M.hbrick ||
        this.material === M.bark || this.material === M.leaves || this.material === M.rock)) {
      const { position, color: tint } = g.attributes;
      const low = this.material === M.leaves ? 0.44 : this.material === M.plaster || this.material === M.hbrick ? 0.72 : 0.59;
      for (let i = 0; i < position.count; i++) {
        const k = low + (1.05 - low) * (position.getY(i) - bb.min.y) / height;
        tint.setXYZ(i, tint.getX(i) * k, tint.getY(i) * k, tint.getZ(i) * k);
      }
    }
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
async function loadSurface(loader, name, repeat = 1, withRoughness = true) {
  const layers = withRoughness ? ['diff', 'nor_gl', 'rough'] : ['diff', 'nor_gl'];
  const maps = await Promise.all(layers.map(async (kind) => {
    const url = new URL(`./assets/surfaces/${name}_${kind}.webp`, import.meta.url);
    const tex = await loader.loadAsync(url.href);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = kind === 'diff' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = ANISO;
    tex.repeat.setScalar(repeat);
    return tex;
  }));
  return { map: maps[0], nmap: maps[1], rmap: maps[2] };
}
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
    const c = 0.88 + n * 0.15 + f * 0.085 - st * 0.18; o.r = c; o.g = c * 0.99; o.b = c * 0.97; o.h = f + n * 0.3;
  }, 1.6)],
  ['concrete', () => { const w = worley(32); return genTex(256, (u, v, o) => {
    const cloud = fbm(u * 6, v * 6, 6, 6, 5), grit = fbm(u * 64, v * 64, 64, 64, 3);
    const damp = smooth(0.02, 0.34, fbm(u * 10, v * 3, 10, 3, 4));
    w(u * 32, v * 32);
    const seed = h1(WID), pore = (1 - smooth(0.035, 0.18, W1)) * (seed > 0.60 ? 1 : 0);
    const grain = (seed - 0.48) * (1 - smooth(0.06, 0.39, W1));
    const c = 0.59 + cloud * 0.13 + grit * 0.06 + grain * 0.13 - pore * 0.21 - damp * 0.11;
    o.r = c * 1.035;
    o.g = c * (1 - damp * 0.026);
    o.b = c * (0.96 - damp * 0.055);
    o.h = grit * 0.32 + cloud * 0.24 + grain * 0.23 - pore * 0.32;
  }, 1.7); }],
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
  ['straw', () => genTex(256, (u, v, o) => {
    const field = pn(u * 9, v * 14, 9, 14);
    const fibre = Math.sin((v + field * 0.017) * 146 * Math.PI);
    const split = h1(Math.floor(u * 18) + 19 * Math.floor(v * 73));
    const ridge = smooth(-0.07, 0.94, fibre) * (0.32 + split * 0.68);
    const base = 0.39 + ridge * 0.27 + field * 0.15;
    o.r = base * 1.2; o.g = base; o.b = base * 0.59; o.h = ridge * 0.57 + field * 0.14;
  }, 2.5)],
  ['water', () => {
    // Campo de altura periódico anisótropo. Las crestas cortas se quiebran
    // con la corriente en vez de repetir ondas sinusoidales cruzadas.
    return genTex(512, (u, v, o) => {
      const drift = pn(u * 4, v * 4, 4, 4);
      const sea = fbm(u * 5 + drift * 0.5, v * 18 + drift * 2.3, 5, 18, 4);
      const chop = fbm(u * 19 + 2.7, v * 35 + drift * 1.7, 19, 35, 3);
      o.r = o.g = o.b = 1; o.h = sea + 0.34 * chop;
    }, 3.7);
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
    // Ramillas escalonadas y agujas en pares. Los extremos quedan dentro
    // del atlas para conservar el recorte al generar los niveles de detalle.
    x.lineCap = 'round';
    for (let row = 0; row < 10; row++) for (const side of [-1, 1]) {
      const key = 77 + row * 71 + side * 13;
      const t = (row + 0.6 * h1(key)) / 10, base = 530 + 421 * t;
      const span = (104 + 104 * h1(key + 1)) * Math.pow(1 - t, 0.63);
      const dx = Math.min(61 + 77 * h1(key + 2), 980 - base);
      const bend = side * (h1(key + 3) - 0.58) * 24;
      const point = (q) => [base + dx * q + bend * Math.sin(q * Math.PI), 255 + side * span * q];
      x.lineWidth = 3.5; x.strokeStyle = '#584734'; x.beginPath();
      for (let j = 0; j <= 12; j++) x.lineTo(...point(j / 12));
      x.stroke();
      const count = Math.ceil(Math.hypot(dx, span) * 0.38);
      for (let i = 0; i < count; i++) {
        const q = i / count, [px, py] = point(q);
        for (const dir of [-1, 1]) {
          const r = h1(key * 63 + i * 11 + dir);
          const a = Math.atan2(side * span, dx + bend * Math.PI * Math.cos(q * Math.PI)) + dir * (0.38 + 0.79 * r);
          const len = (11 + 19 * h1(key + 31 * i + dir)) * (1 - 0.27 * q);
          const light = 19 + 13 * q + 12 * r + 5 * h1(key);
          x.strokeStyle = `hsl(${96 + 29 * r}, ${23 + 13 * q}%, ${light}%)`;
          x.lineWidth = 1.65 + 1.65 * r;
          x.beginPath(); x.moveTo(px, py);
          x.lineTo(px + Math.cos(a) * len, py + Math.sin(a) * len); x.stroke();
        }
      }
    }
    const t = texOf(cv, true); return { map: t };
  }],
  ['sprites', () => {
    const mk = (draw) => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; draw(cv.getContext('2d')); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
    T.soft = mk((x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
    T.smoke = mk((x) => { for (let i = 0; i < 26; i++) { const a = rng() * 6.28, r = rng() * 30, cx = 64 + Math.cos(a) * r, cy = 64 + Math.sin(a) * r, R = 18 + rng() * 22; const g = x.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); } });
    // El mismo atlas para el polvo y las dos nubes de ocultación.
    const atlas=document.createElement('canvas'); atlas.width=256; atlas.height=128;
    const ctx=atlas.getContext('2d');
    ctx.drawImage(T.smoke.image,0,0);
    const pixels=ctx.getImageData(0,0,128,128);
    for (let i=0;i<128*128;i++) {
      const x=i%128, y=i>>7;
      const n=.5+.23*Math.sin(x*.23+Math.sin(.31*y))+.19*Math.cos(.14*y+.23*x)+.08*Math.sin(.61*y+.73*x);
      const fade=smooth(0,13,Math.min(x,y,127-x,127-y));
      const light=165+45*n+45*(1-y/128);
      pixels.data[4*i]=pixels.data[4*i+1]=pixels.data[4*i+2]=light;
      pixels.data[4*i+3]*=fade*(.6+.54*n);
    }
    ctx.putImageData(pixels,0,0);
    ctx.translate(192,64);
    const film=ctx.createRadialGradient(0,0,0,0,0,58);
    for (const [r,c] of [[0,'#abddff14'],[.68,'#bcf8ff27'],[.87,'#fcbbf452'],[.96,'#a7effb90'],[.99,'#faffffed'],[1,'#ffffff00']]) film.addColorStop(r,c);
    ctx.fillStyle=film; ctx.fillRect(-60,-60,120,120);
    ctx.lineCap='round';
    for (const [r,a,b,w,c] of [[51,3.65,4.42,6,'#fffef5f2'],[51,4.62,4.73,5,'#ffffff'],[54,.63,1.95,4,'#ffcbebb4'],[49,.94,2.48,2,'#a6fdfccc'],[55,4.7,5.91,3,'#ffffb795']]) {
      ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath(); ctx.arc(0,0,r,a,b); ctx.stroke();
    }
    T.mist=new THREE.CanvasTexture(atlas); T.mist.colorSpace=THREE.SRGBColorSpace;
    T.flash = mk((x) => { x.translate(64, 64); for (let i = 0; i < 7; i++) { x.rotate(Math.PI * 2 / 7 + rng() * 0.3); const g = x.createLinearGradient(0, 0, 60, 0); g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -6); x.lineTo(58 * (0.6 + rng() * 0.4), 0); x.lineTo(0, 6); x.fill(); } const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(1, 'rgba(255,200,80,0)'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); });
    return {};
  }],
];

/* ---------- materiales ---------- */
export const M = {};
const shaderTime = { value: 0 };
function noFlip(sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }
/* Un único mapa periódico de detalle para bancos de nubes, costra volcánica y
   manchas de humedad. Independiente de la semilla de distribución del mundo. */
function makeWeatherMap() {
  const N = 384, data = new Uint8Array(N * N * 4);
  const seed = SEED, cells = worley(12);
  SEED = seed;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, k = (j * N + i) * 4;
    const n = fbm(u * 4, v * 4, 4, 4, 6, 0.58);
    const f = fbm(u * 16, v * 16, 16, 16, 4);
    cells(u * 12 + n * 0.84 + f * 0.38, v * 12 + f * 0.64);
    data[k] = clamp(128 + 360 * n, 0, 255);
    data[k + 1] = clamp((W2 - W1) * 330, 0, 255);
    data[k + 2] = clamp(128 + 345 * f, 0, 255);
    data[k + 3] = 255 * h1(WID);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
const weather = { value: null };
const weatherSun = { value: new THREE.Vector4() };
function shadeSky(mat) {
  // El cielo físico aporta dispersión atmosférica. La segunda capa se mueve
  // en coordenadas del mundo y usa la dirección solar para iluminar los bordes.
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tWeather: weather, uSunCloud: weatherSun, uClock: shaderTime });
    sh.vertexShader = 'varying vec3 vCloudDir;\n' + sh.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, '$&\nvCloudDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;');
    sh.fragmentShader = 'uniform sampler2D tWeather; uniform vec4 uSunCloud; uniform float uClock; varying vec3 vCloudDir;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `
      vec3 cd = normalize(vCloudDir);
      vec2 skyUV = cd.xz * (0.106 / max(0.09, cd.y + 0.06)) + vec2(0.05, 0.81) + uClock * vec2(0.0009, 0.00032);
      vec4 cloudTex = texture2D(tWeather, skyUV);
      float billow = cloudTex.r + 0.24 * cloudTex.b - 0.12;
      float nextCloud = texture2D(tWeather, skyUV + uSunCloud.xz * 0.014).r;
      float density = smoothstep(0.53, 0.76, billow) * smoothstep(0.015, 0.145, cd.y);
      float lightEdge = clamp(0.68 + (billow - nextCloud) * 1.72 - 0.44 * billow, 0.0, 1.0);
      float sunset = smoothstep(0.12, 0.45, uSunCloud.y);
      vec3 whites = mix(vec3(6.5, 2.85, 1.24), vec3(5.8, 5.95, 6.1), sunset);
      vec3 cloudLight = mix(vec3(0.68, 0.84, 1.13), whites, lightEdge);
      float skyFade = smoothstep(0.0, 0.34, cd.y);
      gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.44, 0.74, 1.11), skyFade * sunset * uSunCloud.w);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, cloudLight, density * 0.88 * uSunCloud.w);
      vec3 nightHaze = mix(vec3(0.021, 0.027, 0.042), vec3(0.002, 0.004, 0.009), smoothstep(-0.01, 0.46, cd.y));
      gl_FragColor.rgb += nightHaze * (1.0 - uSunCloud.w);
      #include <tonemapping_fragment>`);
  };
}

/* Los materiales usan coordenadas en metros. La humedad no se repite con
   cada baldosa y el desgaste de las ruedas sigue los ejes de las calles. */
function ageSurface(mat, road = false) {
  mat.customProgramCacheKey = () => road ? 'eco-road' : 'eco-mineral';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tWeather = weather;
    sh.vertexShader = 'varying vec3 vSite;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSite = (modelMatrix * vec4(position,1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D tWeather; varying vec3 vSite;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      ${road ? `
        vec4 grit = texture2D(tWeather, vSite.xz * 0.039);
        vec2 curb = abs(mod(vSite.xz, 46.0) - 23.0);
        float lane = min(curb.x, curb.y);
        float tracks = 1.0 - smoothstep(0.09, 0.68, abs(abs(lane - 2.86) - 0.79 + (grit.r - 0.5) * 0.29));
        float edges = smoothstep(4.7, 6.0, lane);
        float wet = smoothstep(0.81, 0.96, grit.r + grit.b * 0.14 + edges * 0.24);
        diffuseColor.rgb *= vec3(1.05, 1.015, 0.98) * (0.92 + grit.b * 0.18 - tracks * 0.13 - wet * 0.35) * mix(vec3(1.0), vec3(1.14, 1.08, 0.97), edges);
        roughnessFactor = mix(roughnessFactor * (1.0 - tracks * 0.16), 0.48, wet);
        // Bordes con sedimento y grano de caucho en las zonas de frenado.
        float brakes = 0.35 + 0.65 * smoothstep(0.15, 0.70, grit.r + grit.b * 0.3);
        diffuseColor.rgb *= (1.04 - 0.18 * tracks * brakes) * mix(vec3(1.0), vec3(1.22,1.13,0.93), edges * grit.b);
        float gutter = 1.0 - smoothstep(0.0, 0.15, abs(lane - 5.65));
        vec4 pavement = texture2D(tWeather, vSite.xz * 0.068 + 0.27);
        float split = (1.0 - smoothstep(0.008, 0.043, pavement.g))
          * smoothstep(0.36, 0.68, grit.b + (pavement.a - 0.5) * 0.3);
        diffuseColor.rgb *= 1.0 - 0.32 * gutter - 0.39 * split;
      ` : `
        vec2 wallUV = vec2(vSite.x + vSite.z, vSite.y);
        vec4 wash = texture2D(tWeather, vec2(wallUV.x * 0.084, wallUV.y * 0.019) + vSite.xz * 0.012);
        float damp = smoothstep(0.38, 0.90, wash.r + (wash.b - 0.5) * 0.35);
        diffuseColor.rgb *= mix(vec3(1.025, 1.01, 0.98), vec3(0.68, 0.66, 0.60), damp);
        float skirt = 1.0 - smoothstep(0.0, 0.47 + 0.7 * wash.r, abs(vSite.y - 4.12));
        float vertical = 1.0 - abs(normalize(cross(dFdx(vSite), dFdy(vSite)) + vec3(1e-8)).y);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.54, 0.47, 0.40), skirt * vertical * (0.62 + wash.b * 0.38));
        roughnessFactor = clamp(roughnessFactor - damp * 0.22, 0.31, 1.0);
      `}
    `);
  };
}

const lavaLine = { value: -8000 };
function charVegetation(shader, objectHeight = 'position.y') {
  shader.uniforms.uLavaLine = lavaLine;
  shader.vertexShader = 'varying float vBurnY;\n' + shader.vertexShader.replace(
    '#include <common>', `#include <common>
void burnY(float localY, out float burnHeight) { burnHeight = localY + modelMatrix[3].y; }`
  ).replace('#include <begin_vertex>', `#include <begin_vertex>\nburnY(${objectHeight}, vBurnY);`);
  shader.fragmentShader = 'uniform float uLavaLine; varying float vBurnY;\n' + shader.fragmentShader.replace(
    '#include <color_fragment>', `#include <color_fragment>
    float scorching = 1.0 - smoothstep(uLavaLine + 1.2, uLavaLine + 11.0, vBurnY);
    float ash = dot(diffuseColor.rgb, vec3(.299,.587,.114));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.054,.035,.024) * (.64 + 2.0 * ash), scorching);`
  );
}
function makeMaterials() {
  weather.value = makeWeatherMap();
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const surface = (tex, options = {}) => S({
    map: tex.map, normalMap: tex.nmap, roughnessMap: tex.rmap || null,
    vertexColors: true, roughness: tex.rmap ? 1 : 0.9, ...options,
  });
  M.plaster = surface(T.plaster, { color: 0xf1e9df, normalScale: new THREE.Vector2(0.48, 0.48) });
  M.interiorPlaster = surface(T.plaster, { color: 0xf1eee8, envMapIntensity: 0.63, normalScale: new THREE.Vector2(0.27, 0.27) });
  M.metalSkin = surface(T.metal, { metalness: 0.54, envMapIntensity: 0.69 });
  M.concrete = surface(T.concrete, { color: 0xe1dfdc, normalScale: new THREE.Vector2(0.82, 0.82) });
  M.asphalt = surface(T.asphalt, { normalScale: new THREE.Vector2(0.52, 0.52), envMapIntensity: 0.20 });
  M.roadmark = S({ vertexColors: true, roughness: .91, metalness: 0, envMapIntensity: .17 });
  M.roadmark.onBeforeCompile = (sh) => {
    sh.uniforms.tWeather = weather;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vRoadPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadPaint = vec4((modelMatrix * vec4(position,1.0)).xz, uv);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tWeather; varying vec4 vRoadPaint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
vec2 paved = vRoadPaint.xy;
vec4 dust = texture2D(tWeather, paved * .079);
vec3 chips = texture2D(tWeather, paved * 2.7 + vec2(.37,.13)).rgb;
float nearPaint = 1.0 - smoothstep(12.0,65.0,length(vViewPosition));
vec2 edge = min(vRoadPaint.zw,1.0-vRoadPaint.zw);
float wornEdge = smoothstep(.008,.063,min(edge.x,edge.y));
float chip = chips.r + dust.b*.18 + chips.b*.11;
if (nearPaint > .2 && chip < mix(.53,.34,wornEdge)*nearPaint) discard;
float tracks = smoothstep(.34,.72,dust.r + dust.b*.16);
diffuseColor.rgb *= mix(.91,.67,tracks) * (1.0 - .24*nearPaint*(1.0-wornEdge)) * (.88 + chips.b*.21);
`);
  };
  M.roadmark.customProgramCacheKey = () => 'eco-road-paint';
  M.glass = S({ color: 0x313e42, roughness: 0.115, metalness: 0.19, envMapIntensity: 1.25 });
  M.glassT = S({ color: 0xa9c4cf, roughness: 0.085, metalness: 0, envMapIntensity: 1.16, transparent: true, opacity: 0.18, depthWrite: false });
  M.paintFlat = S({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  M.art = S({ map: artAtlas(), vertexColors: true, roughness: 0.78, metalness: 0 });
  { const ph = new THREE.DataTexture(new Uint8Array([60, 90, 40, 255]), 1, 1); ph.needsUpdate = true;
    M.timp = S({ map: ph, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.35 });
    M.timp.onBeforeCompile = (sh) => {
      charVegetation(sh);
      sh.uniforms.uLod = impU.uLod; sh.uniforms.uCell = impU.uCell;
      sh.vertexShader = 'uniform float uLod, uCell;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `vec2 corner = normal.xy; vec3 toC = cameraPosition - position; toC.y = 0.0; float dl = length(toC); toC = dl > 0.001 ? toC / dl : vec3(0.0, 0.0, 1.0);
  vec2 cellC = (floor(position.xz / uCell) + 0.5) * uCell; bool nearCell = distance(cameraPosition.xz, cellC) < uLod;
  vec3 objectNormal = normalize(toC * 0.5 + vec3(0.0, 0.86, 0.0));`)
        .replace('#include <begin_vertex>', `vec3 transformed = position + vec3(toC.z, 0.0, -toC.x) * corner.x + vec3(0.0, corner.y, 0.0); if (nearCell) transformed = vec3(0.0, -1.0e4, 0.0);`);
    };
    M.timp.customProgramCacheKey = () => 'tree-impostor'; }
  M.wood = surface(T.planks);
  M.parquet = surface(T.parquet, { envMapIntensity: 0.44 });
  M.straw = surface(T.straw, { normalScale: new THREE.Vector2(.64,.64), envMapIntensity: .37 });
  M.plastic = S({ vertexColors: true, roughness: 0.45, metalness: 0 });
  M.carPaint = S({ vertexColors: true, roughness: 0.25, metalness: 0.55, envMapIntensity: 1.3 });
  M.rubber = S({ color: 0x18191b, roughness: 0.92 });
  M.chrome = S({ color: 0xd8dde2, roughness: 0.18, metalness: 1 });
  M.bark = S({ map: T.bark.map, normalMap: T.bark.nmap, roughnessMap: T.bark.rmap || null,
    vertexColors: true, roughness: T.bark.rmap ? 1 : 0.95, normalScale: new THREE.Vector2(0.78, 0.78) });
  M.bark.onBeforeCompile = (shader) => charVegetation(shader);
  M.bark.customProgramCacheKey = () => 'charred-bark';
  M.rock = surface(T.rock, { normalScale: new THREE.Vector2(0.62, 0.62) });
  M.leaves = S({ map: T.leaves.map, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.92, envMapIntensity: 0.45 });
  M.leaves.onBeforeCompile = (sh) => {
    charVegetation(sh);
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
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vMk; varying vec3 vDeviceSurface;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMk = uv.x; vDeviceSurface = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMk; varying vec3 vDeviceSurface;')
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
if (vMk > 9.5) {
  float mk = floor(vMk + 0.5);
  float brushing = dot(vDeviceSurface, vec3(580.0, 440.0, 18.0));
  float grain = cos(brushing + sin(vDeviceSurface.z * 31.0) * 2.0) * 0.5;
  grain *= 1.0 - smoothstep(0.6, 3.0, fwidth(brushing));
  if (mk < 10.5) { roughnessFactor = 0.85 + grain * 0.065; metalnessFactor = 0.0; }
  else if (mk < 11.5) { roughnessFactor = 0.37 + grain * 0.06; metalnessFactor = 0.0; }
  else if (mk < 12.5) { roughnessFactor = 0.17 + grain * 0.06; metalnessFactor = 0.96; }
  else if (mk < 13.5) { roughnessFactor = 0.39 + grain * 0.14; metalnessFactor = 0.85; }
  else if (mk < 14.5) { roughnessFactor = 0.08; metalnessFactor = 0.05; }
  else if (mk < 15.5) { roughnessFactor = 0.45 + grain * 0.08; metalnessFactor = 0.23; }
  else if (mk < 16.5) {
    float fibre = vDeviceSurface.x * 560.0 + vDeviceSurface.z * 420.0 + sin(vDeviceSurface.y * 47.0) * 3.0;
    diffuseColor.rgb *= 0.93 + cos(fibre) * 0.08 * (1.0 - smoothstep(0.5, 3.0, fwidth(fibre)));
    roughnessFactor = 0.76; metalnessFactor = 0.0;
  } else { roughnessFactor = 0.29 + grain * 0.14; metalnessFactor = 0.68; }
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
  const chestFinish = (m, glows = false) => {
    m.onBeforeCompile = (sh) => {
      if (glows) glowCompile(sh);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float chestMetal; varying float vChestMetal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvChestMetal = chestMetal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vChestMetal;')
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.36, vChestMetal);
          metalnessFactor = mix(metalnessFactor, 0.76, vChestMetal);`);
    };
    m.customProgramCacheKey = () => glows ? 'chest-hardware-glow' : 'chest-hardware';
  };
  M.chests.forEach((m, tier) => chestFinish(m, tier >= 5));
  M.chest = M.chests[0];
  M.tiles = surface(T.tiles, { envMapIntensity: 0.38 });
  M.roof = surface(T.roof, { normalScale: new THREE.Vector2(0.9, 0.9) });
  M.vereda = surface(T.vereda);
  M.glowV = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  M.winGlow = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, visible: false });
  { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(cv); M.lpool = new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, visible: false, polygonOffset: true, polygonOffsetFactor: -4 }); }
  M.pool = new THREE.MeshStandardMaterial({ color: 0x46b4dc, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.74, envMapIntensity: 1.3, depthWrite: false });
  M.hbrick = S({ map: T.hbrick.map, normalMap: T.hbrick.nmap, roughnessMap: T.hbrick.rmap || null,
    vertexColors: true, roughness: T.hbrick.rmap ? 1 : 0.9 });
  for (const mineral of [M.plaster, M.concrete, M.hbrick, M.vereda]) ageSurface(mineral);
  ageSurface(M.asphalt, true);
  M.wire = S({ color: 0x1a1a1a, roughness: 0.6 });
  M.supply = S({ map: T.metal.map, normalMap: T.metal.nmap, vertexColors: true, roughness: 0.45, metalness: 0.5, emissive: 0x3a9cff, emissiveIntensity: 0.1 });
  chestFinish(M.supply);
  M.fabricBalloon = S({ color: 0xf0f0f0, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  M.build = [0, 1, 2].map((i) => [1, 0.8, 0.6, 0.4, 0.2, 0].map((k) => {
    const g = 0.45 + 0.55 * k, t = [T.planks, T.bricks, T.metal][i];
    return S({ map: t.map, normalMap: t.nmap, roughnessMap: t.rmap || null, color: new THREE.Color(g, g, g), roughness: t.rmap ? 1 : [0.78, 0.85, 0.42][i], metalness: [0, 0, 0.6][i] });
  }));
}
export const buildMat = (mi, k = 1) => M.build[mi][clamp(Math.round((1 - k) * 5), 0, 5)];
const buildDetailCache = new Map();
export function buildDetails(material, ramp = false) {
  const key = material * 2 + (ramp ? 1 : 0);
  let geo = buildDetailCache.get(key);
  if (!geo) {
    const parts = [], trim = [0x654626,0x746b5d,0x626b68][material], dark = [0x533a24,0x514d46,0x41494a][material];
    const bar = (x,y,z,w,h,d,c) => parts.push([BOXG,mtx(x,y,z,0,0,0,w,h,d),c]);
    const pin = new THREE.CylinderGeometry(.025,.025,.018,6);
    if (ramp) {
      const length = 4 * Math.SQRT2;
      for (const side of [-1,1]) {
        bar(side*1.78,-.188,0,.14,.17,length,trim);
        for(let i=-5;i<=5;i++) parts.push([pin,mtx(side*1.73,.136,i*.46),dark]);
      }
      for(let i=-5;i<=5;i++) bar(0,.127,i*.46,3.64,.01,.018,dark);
      bar(0,-.19,-length/2+.26,3.84,.19,.16,trim);
      bar(0,-.19,length/2-.26,3.84,.19,.16,trim);
    } else {
      for (const side of [-1,1]) {
        const z = side*.164;
        for (const x of [-1.83,1.83]) bar(x,0,z,.18,4,.13,trim);
        for (const y of [-1.86,1.86]) bar(0,y,z,3.88,.18,.13,trim);
        for (let i=1;i<9;i++) {
          const y = -1.86+i*.41;
          if (material===0) bar(0,y,z,3.52,.012,.016,dark);
          else if (material===1 && i%2===0) bar(0,y,z,3.52,.018,.012,dark);
          for (const x of [-1.83,1.83]) parts.push([pin,mtx(x,y,z+side*.074,Math.PI/2),dark]);
        }
        if (material===2) for(const x of [-.89,0,.89]) bar(x,0,z,.05,3.65,.05,trim);
      }
    }
    geo = mergeColored(parts);
    buildDetailCache.set(key,geo);
  }
  const mesh = new THREE.Mesh(geo, M.paintFlat);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}


/* Pabellón de Modo Eco. La geometría comparte medidas con las misiones. */
export function makeEcoCourseRoom(stage) {
  return buildCourse(stage, { Batch, mtx, M, T });
}

export function makeDoubleRoom(mission) {
  const root = new THREE.Group();
  const concrete = new Batch(M.concrete, { uv: 0.34 });
  const fixtures = new Batch(M.metalSkin, { uv: 0.62 });
  const brick = new Batch(M.hbrick, { uv: 0.28 });
  const glass = new Batch(M.glassT, { cast: false });
  const mark = new Batch(M.paintFlat, { cast: false });
  const interior = new Batch(M.interiorPlaster, { uv: 0.45 });
  const lights = new Batch(M.glowV, { cast: false });
  const structure = [concrete, fixtures, brick, glass, mark, interior, lights];
  const anchor = { x: 0, z: 0 };
  const box = (batch, x, y, z, w, h, d, col, yaw = 0) =>
    batch.add(BOXG, mtx(x, y, z, 0, yaw, 0, w, h, d), col, batch.uv, anchor);
  const frame = 0x435052, foundation = 0xb2aaa0, edge = 0xd0c6b2;
  const amber = 0xe1a043, ivory = 0xe2e0d0, mint = 0x72c9ba, blue = 0x59a7e7;
  const [gateX, gateZ] = mission.gate;
  const [plateX, plateZ] = mission.plate;
  const [startX, startZ] = mission.start;
  const radius = mission.plateRadius;
  box(concrete, 0, -0.46, -1, 23.4, 0.82, 29.7, 0x837c73);
  for (const x of [-10.5, 10.5]) {
    box(concrete, x, -0.95, -1, 1.7, 1.08, 29.4, 0xaaa196);
    for (const z of [-12, -1, 10]) {
      box(concrete, x, -32, z, 1.65, 63, 2.05, 0x8d8880);
      box(concrete, x, -1.8, z, 2.42, 0.73, 2.95, 0xa29a8f);
    }
  }
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 6; col++) {
      const shade = new THREE.Color(foundation).multiplyScalar(0.86 + h1(31 * row + col) * 0.22);
      box(concrete, (col - 2.5) * 3.83, -0.06, (row - 3) * 4.17 - 1, 3.81, 0.12, 4.15, shade);
    }
  }
  for (const x of [-11.32, 11.32]) {
    box(concrete, x, 0.25, -1, 0.62, 0.5, 28.7, foundation);
    box(concrete, x, 0.53, -1, 0.7, 0.11, 28.7, edge);
    for (const z of [-13.8, -8.4, -3, 2.4, 7.8, 13]) {
      box(fixtures, x, 0.87, z, 0.12, 0.64, 0.12, frame);
    }
    for (const y of [0.88, 1.18]) box(fixtures, x, y, -0.4, 0.065, 0.055, 26.9, frame);
    box(mark, x * 0.92, 0.004, -1, 0.32, 0.008, 28.5, 0x1b2020);
    for (const dx of [-0.15, 0.15]) box(fixtures, x * 0.92 + dx, 0.011, -1, 0.032, 0.022, 28.5, frame);
    for (let i = 0; i < 190; i++) box(fixtures, x * 0.92, 0.014, i * 0.15 - 15.17, 0.28, 0.018, 0.054, 0x818582);
  }
  for (const z of [-15.05, 13.32]) box(concrete, 0, 0.22, z, 22.15, 0.44, 0.5, foundation);
  for (const [from, to] of [[-11.1, gateX - 2.02], [gateX + 2.02, 11.1]]) {
    const center = (from + to) / 2, width = to - from;
    box(concrete, center, 1.29, gateZ, width, 2.58, 0.49, foundation);
    box(concrete, center, 2.6, gateZ, width + 0.06, 0.11, 0.57, edge);
    // Galería de control sobre los paños fijos. El vano queda libre al enrollar el portón.
    const bays = Math.ceil(width / 3.2), span = width / bays;
    box(brick, center, 1.12, gateZ + 0.23, width, 1.73, 0.05, 0xcab298);
    box(fixtures, center, 0.28, gateZ + 0.26, width, 0.09, 0.11, frame);
    box(concrete, center, 2.47, gateZ - 1.59, width, 4.94, 0.28, foundation);
    box(interior, center, 3.77, gateZ - 1.431, width, 2.23, 0.04, 0xa3a497);
    box(interior, center, 2.64, gateZ - 0.74, width, 0.09, 1.42, 0x777b72);
    box(fixtures, center, 5.04, gateZ - 0.52, width, 0.22, 2.17, frame);
    box(fixtures, center, 4.92, gateZ + 0.38, width, 0.12, 0.18, edge);
    for (const x of [from + 0.1, to - 0.1]) box(concrete, x, 3.78, gateZ - 0.61, 0.2, 2.32, 1.57, foundation);
    for (let i = 0; i < bays; i++) {
      const x = from + (i + 0.5) * span;
      box(glass, x, 3.76, gateZ - 0.06, span - 0.12, 2.24, 0.08, 0xffffff);
      for (const dx of (i ? [0, span / 2] : [-span / 2, 0, span / 2]))
        box(fixtures, x + dx, 3.77, gateZ + 0.04, dx ? 0.15 : 0.055, 2.32, 0.18, frame);
      box(fixtures, x, 4.36, gateZ + 0.04, span, 0.065, 0.17, frame);
      box(concrete, from + i * span + 0.11, 1.28, gateZ + 0.24, 0.22, 2.56, 0.23, edge);
      box(fixtures, x, 4.73, gateZ - 0.8, span * 0.75, 0.10, 0.13, 0x5a625e);
      box(lights, x, 4.67, gateZ - 0.8, span * 0.67, 0.032, 0.063, 0xe0d8ae);
      box(fixtures, x, 2.94, gateZ - 1.04, span * 0.73, 0.62, 0.55, 0x434b47);
      box(fixtures, x, 3.27, gateZ - 0.97, span * 0.79, 0.075, 0.71, 0x8d9187);
      for (let j = 0; j < 3; j++) {
        const panelX = x + (j - 1) * span * 0.23;
        box(fixtures, panelX, 3.55, gateZ - 1.18, span * 0.19, 0.43, 0.16, 0x282e2a);
        box(mark, panelX, 3.57, gateZ - 1.092, span * 0.15, 0.33, 0.018, 0x263d40);
        box(lights, panelX - 0.11, 3.42, gateZ - 1.078, 0.028, 0.022, 0.013, 0x70b890);
      }
    }
  }
  for (const offset of [-2.16, 2.16]) {
    const x = gateX + offset;
    box(fixtures, x, 2.06, gateZ, 0.32, 4.12, 0.7, frame);
    box(fixtures, gateX + offset * 0.974, 2.01, gateZ + 0.39, 0.085, 3.82, 0.08, 0x8a918b);
    for (let i = 0; i < 5; i++) box(fixtures, x, 0.19 + i * 0.72, gateZ + 0.363, 0.1, 0.06, 0.04, 0xa8afa7);
  }
  box(fixtures, gateX, 4.13, gateZ, 4.64, 0.50, 0.8, frame);
  box(fixtures, gateX, 4.31, gateZ + 0.46, 4.73, 0.09, 0.19, 0x656d69);
  for (const offset of [-2.31, 2.31]) {
    const x = gateX + offset;
    box(fixtures, x, 3.71, gateZ + 0.405, 0.19, 0.32, 0.13, 0x717772);
    box(fixtures, x, 3.57, gateZ + 0.45, 0.049, 0.73, 0.043, 0x353a37);
  }
  box(fixtures, gateX, 0.015, gateZ, 4.02, 0.034, 0.48, frame);
  for (let i = 0; i <= 13; i++) box(mark, gateX + i * 0.29 - 1.88, 0.038, gateZ, 0.095, 0.012, 0.45, amber, -0.24);
  for (const offset of [-1.83, 1.83]) {
    box(mark, gateX + offset, 0.009, gateZ + 2.77, 0.085, 0.013, 4.85, ivory);
    box(mark, gateX + offset, 0.009, gateZ - 1.7, 0.085, 0.013, 3.1, mint);
  }
  for (const dz of [2.2, 4.6]) {
    for (const side of [-1, 1]) box(mark, gateX + side * 0.19, 0.013, gateZ + dz, 0.10, 0.012, 0.58, ivory, side * 0.72);
  }
  for (let i = 1; i < mission.route.length; i++) {
    const [x, z] = mission.route[i - 1], [toX, toZ] = mission.route[i];
    const dx = toX - x, dz = toZ - z, length = Math.hypot(dx, dz);
    const rot = Math.atan2(dx, dz) + Math.PI;
    const max = length - (i === mission.route.length - 1 ? radius + 0.3 : 0.3);
    for (let n = 0.75; n < max; n += 1.2) {
      for (const side of [-1, 1]) {
        box(mark, x + (n * dx + 0.14 * side * dz) / length, 0.014,
          z + (n * dz - 0.14 * side * dx) / length, 0.09, 0.012, 0.44, amber, rot + side * 0.65);
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8;
    box(mark, plateX + (radius + 0.08) * Math.cos(angle), 0.012,
      plateZ + (radius + 0.08) * Math.sin(angle), 0.1, 0.015, 0.30, amber, -angle);
  }
  for (let x = -1.56; x <= 1.56; x += 0.52) {
    for (let row = 0; row < 2; row++) box(mark, gateX + x + 0.26 * row, 0.012, gateZ - 2.13 + row * 0.26, 0.25, 0.018, 0.25, mint);
  }
  for (const wall of mission.barriers) {
    const { x, z, w, depth, h } = wall;
    box(concrete, x, h / 2, z, w, h, depth, h < 1 ? 0x50443a : 0x87827a);
    box(fixtures, x, h - 0.025, z, w + 0.035, 0.065, depth + 0.035, h < 1 ? frame : edge);
    if (h > 1 && w > 1) {
      const panels = Math.ceil(w / 3);
      for (const side of [-1, 1]) {
        const front = z + side * depth / 2;
        box(fixtures, x, 0.17, front, w, 0.16, 0.04, frame);
        for (let i = 0; i <= panels; i++) {
          const postX = x + (w - 0.15) * (i / panels - 0.5);
          box(fixtures, postX, h / 2, front, 0.15, h - 0.08, 0.08, frame);
          for (const y of [0.33, h - 0.35]) box(fixtures, postX, y, front + side * 0.04, 0.08, 0.08, 0.05, edge);
        }
      }
    }
    const count = Math.max(2, Math.round(w));
    for (let i = 0; i < count; i++) {
      box(mark, x + w * ((i + 0.5) / count - 0.5), h + 0.012, z, Math.min(w / count * 0.55, 0.42), 0.02,
        Math.min(depth * 0.76, 0.45), amber, depth < 1 ? -0.38 : 0);
    }
  }
  for (const batch of structure) batch.build(root);

  const metal = new THREE.MeshStandardMaterial({ map: T.metal.map, normalMap: T.metal.nmap, normalScale: new THREE.Vector2(0.32, 0.32), color: 0x88938e, roughness: 0.53, metalness: 0.56 });
  const gasket = new THREE.MeshStandardMaterial({ color: 0x293036, roughness: 0.93 });
  const signal = new THREE.MeshStandardMaterial({ color: amber, emissive: amber, emissiveIntensity: 1.1, roughness: 0.48 });
  const gateSignal = signal.clone();
  const diskGeos = new Set();
  const textures = new Set();
  const materials = new Set([metal, gasket, signal, gateSignal]);
  const part = (parent, geometry, material, x, y, z) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    diskGeos.add(geometry);
    return mesh;
  };
  const gate = new THREE.Group();
  gate.position.set(gateX, 0, gateZ);
  root.add(gate);
  const backing = part(gate, new THREE.BoxGeometry(4, 1, 0.22), gasket, 0, 1.92, 0);
  const slat = new THREE.BoxGeometry(3.96, 0.26, 0.30);
  const slats = Array.from({ length: 13 }, (_, i) => part(gate, slat, metal, 0, 0.19 + i * 0.282, 0));
  const gateSeal = part(gate, new THREE.BoxGeometry(3.98, 0.11, 0.32), gasket, 0, 0.105, 0);
  const plate = new THREE.Group();
  plate.position.set(plateX, 0, plateZ);
  root.add(plate);
  part(plate, new THREE.CylinderGeometry(1.98, 2.02, 0.07, 48), gasket, 0, 0.036, 0);
  const topPlate = part(plate, new THREE.CylinderGeometry(1.81, 1.88, 0.10, 48), metal, 0, 0.113, 0);
  const plateLight = part(plate, new THREE.TorusGeometry(1.9, 0.032, 8, 48), signal, 0, 0.078, 0);
  plateLight.rotation.x = -Math.PI / 2;
  plate.scale.set(radius / 2, 1, radius / 2);
  part(root, new THREE.BoxGeometry(1.05, 0.078, 0.042), gateSignal, gateX, 3.94, gateZ + 0.44);
  for (const dx of [-2.23, 2.23]) part(root, new THREE.BoxGeometry(0.075, 0.28, 0.05), gateSignal, gateX + dx, 2.9, gateZ + 0.42);

  function sign(text, w, h, x, y, z, { floor = false, color = '#e9ebe1' } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!floor) {
      ctx.fillStyle = '#293536';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#b5ada0';
      for (const px of [14, 498]) for (const py of [14, 114]) { ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.fillStyle = color;
    ctx.font = '700 49px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = floor ? 10 : 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#202827';
    ctx.strokeText(text, 256, 65, 456);
    ctx.fillText(text, 256, 65, 456);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = ANISO;
    textures.add(map);
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.88, transparent: floor, depthWrite: !floor, polygonOffset: floor, polygonOffsetFactor: -2 });
    materials.add(mat);
    const mesh = part(root, new THREE.PlaneGeometry(w, h), mat, x, y, z);
    mesh.castShadow = false;
    if (floor) mesh.rotation.x = -Math.PI / 2;
  }
  function relayVisual(station, name, color) {
    if (!station) return null;
    const { x, z, r } = station;
    const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.62 });
    materials.add(glow);
    const ring = part(root, new THREE.TorusGeometry(r - 0.05, 0.066, 7, 40), glow, x, 0.035, z);
    ring.rotation.x = -Math.PI / 2;
    part(root, new THREE.CylinderGeometry(0.20, 0.29, 0.045, 8), metal, x, 0.025, z);
    sign(name, 2.8, 0.57, x, 0.018, z + r + 0.52, { floor: true, color: '#1c414a' });
    return glow;
  }
  const echoSensor = relayVisual(mission.echoRelay, 'SENSOR ÁMBAR', amber);
  const runnerContact = relayVisual(mission.runnerRelay, 'CONTACTO AZUL', blue);
  sign(mission.name.toUpperCase(), 3.16, 0.54, gateX, 4.14, gateZ + 0.462);
  sign('PLACA ECO', 2.74, 0.59, plateX, 0.018, plateZ + radius + 0.62, { floor: true, color: '#482a0c' });
  sign('SALIDA', 1.61, 0.39, gateX + 3.10, 2.17, gateZ + 0.261);
  sign('INICIO', 2.64, 0.62, startX, 0.018, startZ + 0.86, { floor: true, color: '#373429' });

  return {
    root,
    update(dt, { pressed, openness, phase, echoReady, relayLeft }) {
      // Las lamas se enrollan detrás del dintel, sin sobresalir por arriba.
      const aperture = openness * 3.79;
      const remaining = 3.82 - aperture;
      backing.visible = remaining > 0.05;
      backing.position.y = aperture + remaining * 0.5;
      backing.scale.y = remaining;
      for (let i = 0; i < slats.length; i++) {
        const lowest = aperture + 0.06 + i * 0.282;
        const visible = clamp(3.88 - lowest, 0, 0.26);
        slats[i].visible = visible > 0.01;
        slats[i].scale.y = visible / 0.26;
        slats[i].position.y = lowest + visible * 0.5;
      }
      gateSeal.position.y = aperture + 0.105;
      gateSeal.visible = aperture < 3.72;
      topPlate.position.y = THREE.MathUtils.damp(topPlate.position.y, pressed ? 0.093 : 0.133, 19, dt);
      const color = pressed || phase === 'won' ? mint : amber;
      signal.color.setHex(color);
      signal.emissive.setHex(color);
      gateSignal.color.setHex(openness > 0.85 ? mint : amber);
      gateSignal.emissive.copy(gateSignal.color);
      if (echoSensor) echoSensor.emissiveIntensity = echoReady ? 1.8 : 0.45;
      if (runnerContact) runnerContact.emissiveIntensity = relayLeft > 0 ? 2.0 : 0.45;
    },
    dispose() {
      root.removeFromParent();
      for (const batch of structure) batch.dispose();
      for (const geometry of diskGeos) geometry.dispose();
      for (const texture of textures) texture.dispose();
      for (const material of materials) material.dispose();
    },
  };
}

/* ---------- cielo, entorno y agua ---------- */
let sky = null, skyEnv = null;
/* hora del día: el sol, el cielo, la niebla y el reflejo del entorno cambian juntos */
export const TOD = {
  manana: { n: 'Mañana', el: 13, az: 108, sun: 0xffdcb4, si: 5.4, fog: [1.5, 1.68, 1.98], hs: 0xd6e6ff, hg: 0x5a6644, hi: 0.58, tur: 2.4, ray: 1.7, mie: 0.006, env: 1.05, exp: 0.54 },
  mediodia: { n: 'Mediodía', el: 38, az: 228, sun: 0xffefdb, si: 5.25, fog: [1.57, 1.80, 2.15], hs: 0xd7e8ff, hg: 0x75634f, hi: 0.67, tur: 2.7, ray: 1.37, mie: 0.0048, env: 1.06, exp: 0.49 },
  noche: { n: 'Noche', el: 34, az: 140, sun: 0x9db4ff, si: 1.6, fog: [0.06, 0.08, 0.14], hs: 0x7381ab, hg: 0x333946, hi: 1.02, tur: 0.6, ray: 0.35, mie: 0.002, env: 0.38, exp: 1.4, night: true },
  atardecer: { n: 'Atardecer', el: 5, az: 252, sun: 0xffa66a, si: 4.15, fog: [1.78, 1.36, 1.14], hs: 0xc5cee5, hg: 0x77664e, hi: 0.94, tur: 7, ray: 2.6, mie: 0.014, env: 0.91, exp: 0.62 },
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
  weatherSun.value.set(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z, P.night ? 0 : 1);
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
    const starImage = document.createElement('canvas');
    starImage.width = starImage.height = 16;
    const ctx = starImage.getContext('2d');
    const halo = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    halo.addColorStop(0, 'rgba(255,255,255,0.9)');
    halo.addColorStop(0.4, 'rgba(255,255,255,0.52)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 16, 16);
    const starMap = new THREE.CanvasTexture(starImage);
    stars = new THREE.Points(g, new THREE.PointsMaterial({
      map: starMap, size: 2, sizeAttenuation: false, vertexColors: true, fog: false,
      transparent: true, depthWrite: false, toneMapped: false,
    }));
    stars.visible = false; stars.frustumCulled = false; scene.add(stars);
    moon = new THREE.Mesh(new THREE.CircleGeometry(7.2, 32), new THREE.MeshBasicMaterial({ color: 0xf2eedc, fog: false, toneMapped: false })); moon.visible = false; scene.add(moon); }
  sky = new Sky(); sky.scale.setScalar(3000);
  const u = sky.material.uniforms;
  u.turbidity.value = 3.0; u.rayleigh.value = 1.25; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.86; u.sunPosition.value.copy(SUN_DIR);
  u.cloudCoverage.value = 0.19; u.cloudDensity.value = 0.34; u.cloudScale.value = 0.00022; u.cloudSpeed.value = 0.00003; u.cloudElevation.value = 0.55;
  shadeSky(sky.material);
  scene.add(sky);
  rebuildEnv();
  scene.environmentIntensity = 1.15;
}
let waterMesh = null, waterU = null;
// Un frente de espuma compartido: el terreno mojado y el agua usan la misma fase.
const shoreShader = `
float shoreRunup(float depth, float clock, vec2 grain) {
  float phase = depth * 9.4 + clock * 2.1 + grain.x * 3.8;
  float crest = smoothstep(0.80, 0.99, sin(phase));
  float waterline = smoothstep(-0.13, -0.006, depth) * (1.0 - smoothstep(0.09, 0.84, depth));
  return crest * waterline * smoothstep(0.23, 0.75, grain.y);
}`;
function makeWater() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0, transparent: true, envMapIntensity: 0.64, depthWrite: false });
  const U = { uTime: shaderTime, tDistort: weather, tWN: { value: T.water.nmap }, tWL: { value: T.waterLo.nmap }, tH: { value: null }, uWorld: { value: WORLD } }; waterU = U;
  m.onBeforeCompile = (sh) => {
    U.tH.value = grass.U ? grass.U.tHeight.value : null;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uTime, uWorld; uniform sampler2D tDistort, tWN, tWL, tH; varying vec3 vWP;
${shoreShader}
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
diffuseColor.rgb = mix(vec3(0.058, 0.13, 0.101), vec3(0.009, 0.041, 0.064), dk);
float mac = texture2D(tWL, vWP.xz * 0.0007 + vec2(0.31, 0.72)).r;
diffuseColor.rgb *= 0.86 + 0.26 * mac;
float eyeGrazing = pow(1.0 - abs(normalize(vec3(cameraPosition.x - vWP.x, cameraPosition.y - vWP.y, cameraPosition.z - vWP.z)).y), 4.0);
diffuseColor.a = mix(0.24, 1.0, smoothstep(0.0, 2.75, wDepth));
diffuseColor.a = mix(diffuseColor.a, 1.0, eyeGrazing * 0.8);
vec2 shoreGrain = texture2D(tDistort, vWP.xz * 0.071).rb;
float wash = shoreRunup(wDepth, uTime, shoreGrain);
float foamW = wash * (1.0 - smoothstep(110.0, 270.0, length(vViewPosition)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.82, 0.81), foamW * 0.89);
diffuseColor.a = max(diffuseColor.a, foamW * 0.75);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.6, foamW);')
      .replace('#include <normal_fragment_maps>', `
float wd = length(vViewPosition), f2 = 1.0 - smoothstep(25.0, 120.0, wd), f1 = 1.0 - 0.85 * smoothstep(55.0, 380.0, wd);
mat2 r1 = mat2(0.825, 0.565, -0.565, 0.825), r2 = mat2(0.454, -0.891, 0.891, 0.454);
vec2 w1 = (r1 * vWP.xz) * 0.045 + vec2(uTime * 0.018, uTime * 0.011);
vec2 w2 = (r2 * vWP.xz) * 0.12 + vec2(-uTime * 0.026, uTime * 0.017);
vec2 w3 = (r1 * vWP.xz) * 0.009 + vec2(uTime * 0.005, -uTime * 0.004), w3b = (r2 * vWP.xz) * 0.0123 + vec2(-uTime * 0.004, uTime * 0.003) + 0.37;
vec2 w4 = (r2 * vWP.xz) * 0.0021 + vec2(uTime * 0.0021, uTime * 0.0013);
vec2 swirl = texture2D(tDistort, vWP.xz * 0.0024 + uTime * vec2(0.0006, -0.0008)).rb - 0.5;
w1 += swirl * 0.25; w2 -= swirl.yx * 0.32;
w3 += swirl * 0.22; w3b -= swirl.yx * 0.19; w4 += swirl * 0.062;
vec3 n1 = mix(texture2D(tWL, w1 * 0.7).xyz, texture2D(tWN, w1).xyz, f2) * 2.0 - 1.0, n2 = texture2D(tWN, w2).xyz * 2.0 - 1.0, n3 = (texture2D(tWL, w3).xyz + texture2D(tWL, w3b).xyz) - 1.0, n4 = texture2D(tWL, w4).xyz * 2.0 - 1.0;
vec3 wn = normalize(vec3(n1.xy * 0.27 * f1 + n2.xy * 0.18 * f2 + n3.xy * (0.27 - 0.07 * (1.0 - f1)) + n4.xy * 0.1 * (1.0 - f2), 1.0));
normal = perturbW(-vViewPosition, normal, wn, vWP.xz * 0.045);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
reflectedLight.directSpecular *= 0.34 * (1.0 - foamW);
reflectedLight.indirectSpecular *= mix(vec3(0.30, 0.45, 0.56), vec3(0.83, 0.88, 0.93), eyeGrazing) * (1.0 - foamW);
reflectedLight.directDiffuse *= 1.0 - eyeGrazing * 0.42;
reflectedLight.indirectDiffuse *= vec3(0.66, 0.84, 0.9);`);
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
  const U = { tWeather: weather, uHoles: terrainHolesU, uTime: shaderTime, tG: { value: T.grass.map }, tGn: { value: T.grass.nmap }, tD: { value: T.dirt.map }, tDn: { value: T.dirt.nmap }, tS: { value: T.sand.map }, tSn: { value: T.sand.nmap }, tR: { value: T.rock.map }, tRn: { value: T.rock.nmap } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 splat;\nattribute float tint;\nvarying vec4 vSplat;\nvarying vec3 vWP;\nvarying float vTint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvTint = tint;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tWeather, tG, tGn, tD, tDn, tS, tSn, tR, tRn; uniform float uTime; uniform vec4 uHoles[4];
varying vec4 vSplat; varying vec3 vWP; varying float vTint;
vec3 tNormal; float tWet;
${shoreShader}
vec3 perturbT(vec3 eye, vec3 N, vec3 mapN, vec2 uv) {
  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 Tg = q1p * st0.x + q0p * st1.x, Bg = q1p * st0.y + q0p * st1.y;
  float det = max(dot(Tg, Tg), dot(Bg, Bg)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  return normalize(Tg * (mapN.x * sc) + Bg * (mapN.y * sc) + N * mapN.z);
}`).replace('#include <map_fragment>', `
for (int i = 0; i < 4; i++) { vec4 hq = uHoles[i]; if (vWP.x > hq.x && vWP.x < hq.z && vWP.z > hq.y && vWP.z < hq.w) discard; }
// Las superficies de terreno cercanas se miden en metros. Para
// romper repeticiones, la segunda muestra usa escala, giro y origen distintos.
vec2 uA = vWP.xz * 0.47, uB = mat2(0.79,-0.61,0.61,0.79) * vWP.xz * 0.083 + 13.7;
vec3 cg = mix(texture2D(tG, uA).rgb, texture2D(tG, uB).rgb, 0.36);
vec3 cd = mix(texture2D(tD, uA * 1.67).rgb, texture2D(tD, uB * 1.7).rgb, 0.35) * vec3(1.04, 0.88, 0.71);
vec3 cs = mix(texture2D(tS, uA).rgb, texture2D(tS, uB).rgb, 0.4);
vec3 cr = mix(texture2D(tR, uA * 0.6).rgb, texture2D(tR, uB).rgb, 0.4);
vec4 hb = vec4(dot(cg, vec3(0.33)), dot(cd, vec3(0.33)), dot(cs, vec3(0.33)), dot(cr, vec3(0.33)));
vec4 ww = vSplat * (0.55 + hb * 1.4); ww = pow(max(ww, vec4(0.0)), vec4(2.2)); ww /= max(dot(ww, vec4(1.0)), 1e-4);
vec3 col = cg * ww.x + cd * ww.y + cs * ww.z + cr * ww.w;
vec3 surfaceNormal = cross(dFdx(vWP), dFdy(vWP));
float slope = 1.0 - abs(surfaceNormal.y) * inversesqrt(max(dot(surfaceNormal, surfaceNormal), 1e-9));
float strata = 0.5 + 0.5 * sin(vWP.y * 0.54 + cg.r * 11.0 + cr.r * 8.0);
float sunBaked = smoothstep(0.12, 0.52, cd.r + cg.g * 0.16);
vec4 patchiness = texture2D(tWeather, vWP.xz * 0.0032);
float drought = smoothstep(0.26, 0.84, patchiness.r + 0.18 * (patchiness.b - 0.5));
col *= mix(vec3(0.82, 0.91, 0.89), vec3(1.27, 1.09, 0.94), drought) * (0.93 + 0.14 * patchiness.b);
col *= mix(vec3(0.92, 0.97, 0.98), vec3(1.07, 1.03, 0.94), sunBaked * (ww.x + ww.y));
col *= 1.0 - 0.16 * strata * smoothstep(0.12, 0.72, slope) * ww.w;
vec2 shoreGrain = texture2D(tWeather, vWP.xz * 0.071).rb;
float dampEdge = 0.52 + shoreGrain.x * 0.42;
tWet = (1.0 - smoothstep(0.27, dampEdge, vWP.y)) * (ww.z + ww.y) * (1.0 - slope * 0.4);
col *= mix(1.0, 0.5, tWet) * vTint;
col *= mix(vec3(0.3, 0.46, 0.48), vec3(1.0), smoothstep(-3.0, 0.25, vWP.y));
float foam = shoreRunup(0.25 - vWP.y, uTime, shoreGrain);
col = mix(col, vec3(0.76, 0.82, 0.81), foam * (0.80 - slope * 0.35));
diffuseColor.rgb *= col;
vec2 uC = uA * 3.3;
vec3 nm = (texture2D(tGn, uA).xyz * 2.0 - 1.0) * ww.x + (texture2D(tDn, uA * 1.67).xyz * 2.0 - 1.0) * ww.y + (texture2D(tSn, uA).xyz * 2.0 - 1.0) * ww.z + (texture2D(tRn, uA * 0.6).xyz * 2.0 - 1.0) * ww.w;
nm.xy += ((texture2D(tGn, uC).xy * 2.0 - 1.0) * ww.x + (texture2D(tDn, uC).xy * 2.0 - 1.0) * ww.y + (texture2D(tRn, uC * 0.6).xy * 2.0 - 1.0) * ww.w) * 0.45;
tNormal = normalize(vec3(nm.xy * 0.55, max(nm.z, 0.32)));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.32, tWet), 0.65, foam);')
      .replace('#include <normal_fragment_maps>', 'normal = perturbT(-vViewPosition, normal, tNormal, vWP.xz * 0.47);');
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
  /* Hojas plegadas con una nervadura central y alturas irregulares. */
  const pos = [], bladeUV = [], idx = [];
  for (let b = 0; b < 6; b++) {
    const a = rng() * Math.PI * 2, r = rng() * 0.16, ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const rot = rng() * Math.PI * 2, lean = 0.14 + rng() * 0.34, width = 0.014 + rng() * 0.026;
    const cx = Math.cos(rot), sz = Math.sin(rot), start = pos.length / 3;
    const height = 0.57 + 0.58 * h1(b + 37);
    for (let s = 0; s <= 3; s++) {
      const t = s / 3;
      const w = width * (0.59 + 0.41 * Math.sin(t * Math.PI)) * (1 - t * 0.98);
      const profile = s === 0 ? [-1, 1] : s === 3 ? [0] : [-1, 0, 1];
      for (const side of profile) {
        const lx = side * w * 0.5 + 0.04 * t * t * Math.sin(rot);
        const lz = lean * t * t + Math.abs(side) * w * 0.21;
        pos.push(ox + lx * cx - lz * sz, t * height, oz + lx * sz + lz * cx);
        bladeUV.push(side, t);
      }
    }
    const bladeFaces = [0, 1, 3, 0, 3, 2, 1, 4, 3, 2, 3, 5, 3, 6, 5,
      3, 4, 6, 4, 7, 6, 5, 6, 8, 6, 7, 8];
    for (const v of bladeFaces) idx.push(start + v);
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('bladeUV', new THREE.Float32BufferAttribute(bladeUV, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const MAX = 90000, P = 100, aPos = new Float32Array(MAX * 2), aRnd = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) { aPos[i * 2] = rng() * P; aPos[i * 2 + 1] = rng() * P; aRnd[i * 4] = rng() * 6.283; aRnd[i * 4 + 1] = 0.22 + rng() * 0.37; aRnd[i * 4 + 2] = rng(); aRnd[i * 4 + 3] = rng() * 0.98 + 0.02; }
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 4));
  geo.instanceCount = 30000;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  grass.U = { tHeight: { value: hTex }, tDens: { value: grass.densTex }, uCam: { value: new THREE.Vector3() }, uTime: shaderTime, uPatch: { value: P }, uWorld: { value: WORLD } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, grass.U, { uLavaLine: lavaLine });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D tHeight, tDens; uniform vec3 uCam; uniform float uTime, uPatch, uWorld, uLavaLine;
attribute vec2 aPos, bladeUV; attribute vec4 aRnd; varying vec2 vBlade; varying float vVar; varying float vDry;`)
      .replace('#include <beginnormal_vertex>', `
float c = cos(aRnd.x), sn = sin(aRnd.x);
mat2 tuftRotation = mat2(c, -sn, sn, c);
vec3 objectNormal = normal;
objectNormal.xz = tuftRotation * objectNormal.xz;`)
      .replace('#include <begin_vertex>', `
vec3 transformed = vec3(position);
vec2 base = uCam.xz - uPatch * 0.5;
vec2 wp = base + mod(aPos - base, uPatch);
vec2 tuv = (wp + uWorld * 0.5) / uWorld;
float th = texture2D(tHeight, tuv).r;
float dens = texture2D(tDens, tuv).r;
float fade = 1.0 - smoothstep(uPatch * 0.3, uPatch * 0.47, length(wp - uCam.xz));
float shore = smoothstep(uLavaLine + 0.24, uLavaLine + 2.2, th);
float field = sin(wp.x * 0.28 + wp.y * 0.20) * sin(wp.y * 0.31 - wp.x * 0.13);
float neighborhood = smoothstep(-0.82, 0.72, field);
float s = aRnd.y * mix(0.62, 1.22, neighborhood) * step(aRnd.w, dens) * fade * shore;
vDry = 1.0 - smoothstep(uLavaLine + .2, uLavaLine + 4.8, th);
vBlade = bladeUV; vVar = clamp(aRnd.z * 0.76 + 0.30 * neighborhood, 0.0, 1.0);
transformed.xz = tuftRotation * transformed.xz * (0.52 + s * 0.79) * step(0.001, s);
transformed.y *= s;
float gust = sin(uTime * 1.54 + wp.x * 0.21 + wp.y * 0.14);
float flutter = sin(uTime * 3.9 + wp.x * 0.82 - wp.y * 0.55 + aRnd.x);
float bend = bladeUV.y * bladeUV.y * s;
transformed.xz += vec2(0.25, 0.14) * (0.39 + 0.52 * gust) * bend;
transformed.z += flutter * 0.062 * bend;
transformed.xz += wp; transformed.y += th - 0.03;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBlade; varying float vVar; varying float vDry;')
      .replace('#include <color_fragment>', `
vec3 green = mix(vec3(0.060, 0.092, 0.030), vec3(0.152, 0.177, 0.067), vVar);
vec3 straw = mix(vec3(0.23, 0.195, 0.087), vec3(0.37, 0.30, 0.148), vVar);
float ripened = smoothstep(0.57, 0.97, vBlade.y) * smoothstep(0.69, 0.97, vVar);
float vein = 1.0 - smoothstep(0.03, 0.20 + fwidth(vBlade.x), abs(vBlade.x));
vec3 leaf = mix(green, straw, ripened);
leaf = mix(vec3(0.026, 0.041, 0.012), leaf, smoothstep(0.02, 0.64, vBlade.y));
leaf *= 1.0 + vein * 0.13 * vBlade.y;
diffuseColor.rgb = mix(leaf, vec3(0.09, 0.058, 0.033), vDry);`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
vec3 skyUp = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);
normal = normalize(0.64 * normal + skyUp * (0.59 + 0.30 * vBlade.y));`);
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
  const tri = (pts,pv) => {
    const k=pos.length/3; for (const p of pts) { pos.push(...p);part.push(pv); }
    idx.push(k,k+1,k+2);
  };
  for (let k=0;k<5;k++) {
    const a=k*Math.PI*2/5, len=.035+.006*Math.sin(k*4.4), wx=Math.cos(a), wz=Math.sin(a);
    const loc=(r,w,y)=>[wx*r-wz*w,y,wz*r+wx*w];
    const root=loc(.007,0,1), side1=loc(len*.69,.014,1.018), side2=loc(len*.69,-.014,1.013);
    const tip=loc(len,0,.993+.026*Math.sin(a*1.6)), mid=loc(len*.64,0,1.04);
    for (const [u,v] of [[root,side1],[side1,tip],[tip,side2],[side2,root]]) tri([u,v,mid],1);
    tri([[0,1.02,0],loc(.012,-.007,1.016),loc(.013,.008,1.02)],2);
  }
  tri([[0,.28,0],[.026,.48,-.014],[.009,.33,.011]],0);
  tri([[0,.4,0],[-.028,.63,.014],[-.012,.49,-.011]],0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geo.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  geo.setIndex(idx);
  const MAX = 16000, P = 60, aPos = new Float32Array(MAX * 2), aRnd = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) { aPos[i * 2] = rng() * P; aPos[i * 2 + 1] = rng() * P; aRnd[i * 4] = rng() * 6.283; aRnd[i * 4 + 1] = 0.22 + rng() * 0.2; aRnd[i * 4 + 2] = rng(); aRnd[i * 4 + 3] = rng(); }
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 2));
  geo.setAttribute('aRnd', new THREE.InstancedBufferAttribute(aRnd, 4));
  geo.instanceCount = Math.floor(Q.grass * 0.079);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  flowers.U = { tHeight: grass.U.tHeight, tDens: grass.U.tDens, uCam: grass.U.uCam, uTime: shaderTime, uPatch: { value: P }, uWorld: grass.U.uWorld };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, flowers.U, { uLavaLine: lavaLine });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform sampler2D tHeight, tDens; uniform vec3 uCam; uniform float uTime, uPatch, uWorld, uLavaLine;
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
float s = aRnd.y * step(0.55, dens) * step(aRnd.w, clump) * fade * step(uLavaLine + 1.5, th);
vPart = part; vVar = aRnd.z;
float c = cos(aRnd.x), sn = sin(aRnd.x);
transformed.xz = mat2(c, -sn, sn, c) * transformed.xz * (part > 0.5 ? 1.0 + aRnd.z * 0.6 : 1.0);
transformed *= s > 0.0 ? 1.0 : 0.0;
transformed.y *= s;
float wv = sin(uTime * 1.9 + wp.x * 0.4 + wp.y * 0.25) * 0.05;
transformed.x += wv * position.y * s; transformed.xz += wp; transformed.y += th - 0.02;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPart; varying float vVar;')
      .replace('#include <color_fragment>', `vec3 fc = vVar < 0.3 ? vec3(0.92, 0.9, 0.84) : vVar < 0.5 ? vec3(0.95, 0.76, 0.12) : vVar < 0.68 ? vec3(0.55, 0.36, 0.85) : vVar < 0.84 ? vec3(0.9, 0.24, 0.2) : vec3(0.98, 0.55, 0.72);
diffuseColor.rgb = vPart > 1.5 ? vec3(.33,.21,.063) : vPart > 0.5 ? fc * 0.64 : vec3(0.08, 0.14, 0.048);`);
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
  // El shader usa la posición real para elegir el nivel de detalle. Estos
  // árboles no se descartan por celda, así que basta un solo lote para todos.
  return B.add(g, null, tint, 0, { x: 0, z: 0 });
}
function barkUV(geometry, radius, height) {
  if (!T.bark.rmap) return 0.8;
  const uv = geometry.attributes.uv, p = geometry.parameters;
  const outer = (p.radialSegments + 1) * (p.heightSegments + 1);
  // Redondear a un número entero de repeticiones oculta la costura longitudinal.
  const around = Math.max(1, Math.round(Math.PI * radius));
  for (let i = 0; i < outer; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * height * 0.5);
  return 0;
}
export function addTree(B, x, y, z, kind, s) {
  touchPush('arbol', x, y, z, 0, { fn: 'tree', a: [kind, s] });
  const R = [], AT = { x, z }, tbk = B.tbark || B.bark, tlv = B.tleaves || B.leaves, imp = B.timp;
  // Ensanchar el cuello y marcar raíces sin alterar radios, alturas ni el generador de posiciones.
  const flare = (tr, radius, height) => {
    const p = tr.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) / height, angle = Math.atan2(p.getZ(i), p.getX(i));
      const ridge = 0.5 + 0.5 * Math.cos(angle * 5 + x - z);
      const k = 1 + (0.31 + ridge * 0.49) * Math.exp(-u * 17) + ridge * 0.07;
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    tr.computeVertexNormals();
    R.push(tbk.add(tr, mtx(x, y, z), 0xf1e8d6, barkUV(tr, radius, height), AT));
  };
  const leafTint = () => {
    const dry = smooth(-0.17, 0.28, pn(x * 0.019, z * 0.019, 64, 64));
    return new THREE.Color().setRGB(0.51 + dry * 1.27 + rng() * 0.23, 0.62 + dry * 0.31 + rng() * 0.29, 0.67 - dry * 0.34 + rng() * 0.25);
  };
  if (kind === 0) {
    const H = (4.2 + rng() * 1.8) * s, bend = (rng() - 0.5) * 0.6;
    const tr = new THREE.CylinderGeometry(0.15 * s, 0.32 * s, H, 9, 6); tr.translate(0, H / 2, 0);
    const tp = tr.attributes.position; for (let i = 0; i < tp.count; i++) { const t = tp.getY(i) / H; tp.setX(i, tp.getX(i) + bend * t * t * s); }
    flare(tr, 0.32 * s, H);
    const centers = [new THREE.Vector3(bend * s, H + 0.5 * s, 0)];
    const nb = 3 + Math.floor(rng() * 2);
    for (let i = 0; i < nb; i++) {
      const a = (i / nb) * Math.PI * 2 + rng(), y0 = H * (0.55 + rng() * 0.25), len = (1.7 + rng() * 0.8) * s, tilt = 0.7 + rng() * 0.3;
      const br = new THREE.CylinderGeometry(0.05 * s, 0.12 * s, len, 6); br.translate(0, len / 2, 0);
      const bm = mtx(x + bend * s * (y0 / H) ** 2, y + y0, z, 0, a, tilt);
      R.push(tbk.add(br, bm, 0xffffff, barkUV(br, 0.12 * s, len), AT));
      centers.push(new THREE.Vector3(0, len, 0).applyMatrix4(mtx(bend * s * (y0 / H) ** 2, y0, 0, 0, a, tilt)));
    }
    const crown = new THREE.Vector3(); centers.forEach((c) => crown.add(c)); crown.divideScalar(centers.length);
    const leaves = [];
    for (const c of centers) {
      const cr = (1.35 + rng() * 0.5) * s, n = 15 + Math.floor(rng() * 6);
      for (let i = 0; i < n; i++) {
        _v.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize().multiplyScalar(cr * Math.cbrt(rng()) * 0.85);
        const p = c.clone().add(_v); _e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
        const span = (1.32 + h1(x + i * 29 + c.x) * 0.93) * s;
        p.y += (c.y - crown.y) * 0.23;
        leaves.push(card(span * 1.14, span * 0.92, 0, p, _e, c, 0.64));
      }
    }
    const lg = mergeGeometries(leaves, false); lg.applyMatrix4(mtx(x, y, z));
    { const t = leafTint(); R.push(tlv.add(lg, null, t, undefined, AT)); if (imp) R.push(impostor(imp, 0, x, y, z, s, t)); }
    return { ranges: R, trunkR: 0.3 * s, crownY: y + H, crownR: 2.2 * s, height: H + 2 * s, cx: x + bend * s, cz: z };
  }
  if (kind === 2) {
    const H = (11 + rng() * 4) * s;
    const tr = new THREE.CylinderGeometry(0.1 * s, 0.3 * s, H * 0.92, 9, 4); tr.translate(0, H * 0.46, 0);
    flare(tr, 0.3 * s, H * 0.92);
    const leaves = [];
    for (let i = 0; i < 80; i++) {
      const t = 0.2 + rng() * 0.82, rr = 1.58 * s * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.95)), 0.75) * (0.4 + rng() * 0.6), a = rng() * 6.283;
      const p = new THREE.Vector3(Math.cos(a) * rr, H * t, Math.sin(a) * rr); _e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28);
      leaves.push(card(1.58 * s, 2.28 * s, 0, p, _e, new THREE.Vector3(0, p.y, 0), 0.15));
    }
    const lg = mergeGeometries(leaves, false); lg.applyMatrix4(mtx(x, y, z));
    { const t = new THREE.Color().setRGB(0.78 + rng() * 0.15, 0.92 + rng() * 0.12, 0.62 + rng() * 0.15); R.push(tlv.add(lg, null, t, undefined, AT)); if (imp) R.push(impostor(imp, 2, x, y, z, s, t)); }
    return { ranges: R, trunkR: 0.3 * s, crownY: y + H * 0.6, crownR: 1.6 * s, height: H, cx: x, cz: z };
  }
  const H = (7.5 + rng() * 3) * s;
  const tr = new THREE.CylinderGeometry(0.09 * s, 0.33 * s, H, 9, 4); tr.translate(0, H / 2, 0);
  flare(tr, 0.32 * s, H);
  const leaves = [], limbs = [], L = 8, center = new THREE.Vector3(0, H * 0.6, 0);
  for (let l = 0; l < L; l++) {
    const t = l / L, yy = H * (0.22 + t * 0.74), rr = (1 - t) * 2.7 * s + 0.5, k = 7 + Math.floor((1 - t) * 4);
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + rng() * 0.5 + l;
      const sag = rng(), variation = h1(l * 51 + i * 7 + Math.floor(x + z));
      // Horquillas asimétricas en los pisos bajos. Los brotes se separan del
      // tronco y dejan ver la madera hasta el primer grupo de acículas.
      const low = l < 3, seed = x * 2.13 - z * 1.3 + l * 137 + i * 19;
      const length = rr * (.86 + variation * .42);
      const width = length * (low ? .32 + sag * .16 : .48 + sag * .19) + .17 * s;
      const start = low ? .13 + .12 * h1(seed) : 0;
      const rise = .06 + .31 * t + (h1(seed+1) - .5) * .31;
      const fall = .19 + sag * .20;
      const baseY = yy + (h1(seed+2) - .5) * 1.02 * s;
      const twist = (h1(seed+3) - .5) * 1.38;
      const straight = l >= 5;
      const g = new THREE.PlaneGeometry(length, width, straight ? 1 : 2, 2).toNonIndexed();
      const { uv, position } = g.attributes;
      for (let q = 0; q < uv.count; q++) {
        const u = uv.getX(q), along = start + (1-start)*u, across = position.getY(q);
        uv.setXY(q, .501 + u * .498, sag < .5 ? 1 - uv.getY(q) : uv.getY(q));
        const drop = Math.abs(across) * (.29 + variation * .46 + .25 * u);
        const bend = length * along * (rise - fall * along);
        position.setXYZ(q, length * along, bend + across * twist * (1 - 1.6*u) - drop,
          -across * (1.08 - along * .22) + (variation - .5) * along * along * width * .51);
      }
      const ca = Math.cos(a), sa = Math.sin(a);
      const n = g.attributes.normal;
      for (let q = 0; q < n.count; q++) {
        const edge = position.getZ(q) / width;
        _v.set(.18 + .85 * uv.getX(q), 1, edge * 1.4).normalize();
        n.setXYZ(q, _v.x, _v.y, _v.z);
      }
      g.rotateY(a).translate(0, baseY, 0);
      leaves.push(g);
      const fork = .5 + .5 * start, reach = length * fork;
      // En la punta del árbol el eje es recto y la horquilla se interpola sobre él.
      const curve = straight ? 1 : fork;
      const lateral = (variation - .5) * fork * curve * width * .51;
      const joint = new THREE.Vector3(ca*reach + sa*lateral, baseY + reach*(rise - fall*curve), -sa*reach + ca*lateral);
      if (low) {
        // Cuatro caras por rama. Todas se talan junto con el tronco.
        const radius = s * (.063 + .047 * variation) * (1 - t);
        const root = baseY + length * fall * start * fork;
        const ring = [[0,root+radius,0],[sa*radius,root,ca*radius],[0,root-radius,0],[-sa*radius,root,-ca*radius]];
        for (let j=0; j<4; j++) limbs.push(...ring[j], ...ring[(j+1)%4], joint.x,joint.y,joint.z);
      }
      if (low || i % 2 === 0) {
        const side = i%2 ? -1 : 1, yaw = a + side * (.26 + .59 * h1(seed+4));
        const tilt = -.63 + .62 * t + .89 * h1(seed+5), span = length * (.34 + sag * .24);
        const rot = new THREE.Euler(.37 + twist, yaw, tilt, 'YXZ');
        const tip = new THREE.Vector3(span*.5,0,0).applyEuler(rot).add(joint);
        leaves.push(card(span,width*.72,1,tip,rot,center,.9));
      }
    }
  }
  const wood = new THREE.BufferGeometry();
  wood.setAttribute('position',new THREE.Float32BufferAttribute(limbs,3));
  R.push(tbk.add(wood,mtx(x,y,z),0xc8ad88,1.5,AT));
  for (let i = 0; i < 2; i++) leaves.push(card(1.65 * s, 1.04 * s, 1, new THREE.Vector3(0, H - 0.24 * s, 0), new THREE.Euler(0, i * Math.PI / 2, Math.PI / 2), center));
  const lg = mergeGeometries(leaves, false); lg.applyMatrix4(mtx(x, y, z));
  { const t = leafTint(); t.multiply(new THREE.Color().setRGB(0.84, 0.76, 0.76)); R.push(tlv.add(lg, null, t, undefined, AT)); if (imp) R.push(impostor(imp, 1, x, y, z, s, t)); }
  return { ranges: R, trunkR: 0.3 * s, crownY: y + H * 0.55, crownR: 2.0 * s, height: H, cx: x, cz: z };
}
export function addBush(B, x, y, z, s) {
  touchPush('arbusto', x, y, z, 0, { fn: 'bush', a: [s] });
  const leaves = [], c = new THREE.Vector3(0, 0.5 * s, 0);
  for (let i = 0; i < 10; i++) { _v.set(rng() - 0.5, rng() * 0.5, rng() - 0.5).multiplyScalar(1.4 * s); const p = c.clone().add(_v); _e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28); leaves.push(card(1.3 * s, 1.3 * s, 0, p, _e, c, 0.8)); }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + x, r = (0.64 + h1(z + i) * 0.31) * s;
    const p = new THREE.Vector3(Math.cos(a) * r, (0.38 + h1(x + i) * 0.45) * s, -Math.sin(a) * r);
    leaves.push(card(1.02 * s, 0.88 * s, 0, p, new THREE.Euler(0, a, 0.7, 'YXZ'), c, 0.54));
  }
  const g = mergeGeometries(leaves, false); g.applyMatrix4(mtx(x, y, z));
  B.leaves.add(g, null, new THREE.Color().setRGB(0.75 + rng() * 0.2, 0.85 + rng() * 0.15, 0.6 + rng() * 0.2));
}
function vn3(x, y, z) { return (Math.sin(x * 1.7 + y * 9.1 + z * 4.3) * Math.cos(x * 3.1 - z * 2.3 + y * 1.3) + Math.sin(y * 5.3 + z * 7.1 - x * 2.9) * 0.5) / 1.5; }
export function addRock(B, x, y, z, sx, sy, sz, rot) {
  touchPush('roca', x, y, z, rot || 0, { fn: 'rock', a: [sx, sy, sz] });
  let g = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, o = rng() * 100;
  const dip = (h1(o) - 0.5) * 0.38, top = 0.83 + 0.12 * h1(o + 1);
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const k = 1 + vn3(_v.x * 1.3 + o, _v.y * 1.3, _v.z * 1.3) * 0.22 + vn3(_v.x * 3.7, _v.y * 3.7 + o, _v.z * 3.7) * 0.08;
    // Fracturas oblicuas y caras de estratificación sobre el mismo volumen colisionable.
    const cap = top + dip * _v.x - 0.07 * _v.z;
    const plane = 0.91 - 0.24 * _v.y + 0.16 * _v.z;
    _v.multiplyScalar(k);
    _v.x = Math.min(_v.x, plane);
    _v.y = Math.min(_v.y, cap) - 0.028 * Math.sin((_v.y - dip * _v.x) * 17);
    if (_v.y < -0.35) _v.y = -0.35 + (_v.y + 0.35) * 0.47;
    p.setXYZ(i, _v.x * sx, _v.y * sy, _v.z * sz);
  }
  g.computeVertexNormals();
  const tint = new THREE.Color().setRGB(0.58 + rng() * 0.14, 0.57 + rng() * 0.12, 0.55 + rng() * 0.12);
  const faceted = g.toNonIndexed(), smoothNormals = faceted.attributes.normal.clone();
  faceted.computeVertexNormals();
  // Proyectar por triángulo antes de suavizar, así una misma cara no mezcla ejes UV.
  faceted.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(faceted.attributes.position.count * 2), 2));
  worldUV(faceted, 0.55);
  const normals = faceted.attributes.normal, soft = new THREE.Vector3();
  for (let i = 0; i < normals.count; i++) {
    _v.fromBufferAttribute(normals, i).lerp(soft.fromBufferAttribute(smoothNormals, i), 0.39).normalize();
    normals.setXYZ(i, _v.x, _v.y, _v.z);
  }
  tint.lerp(new THREE.Color(0xd5bba1), h1(o + 2) * 0.56);
  return [B.rock.add(faceted, mtx(x, y, z, 0, rot), tint, 0)];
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

// Sólo para los pisos cerrados. La vidriera de la planta baja sigue
// siendo transparente y permite ver a los jugadores de ambos lados.
const apartmentPanes = [];
function apartmentWindows(B) {
  if (!M.apartmentWindows) {
    const S = 192, canvas = document.createElement('canvas');
    canvas.width = 4 * S; canvas.height = 2 * S;
    const ctx = canvas.getContext('2d');
    const rect = (x,y,w,h,c) => { ctx.fillStyle = c; ctx.fillRect(x,y,w,h); };
    for (let i = 0; i < 8; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      ctx.save();
      ctx.translate(col*S, row*S);
      ctx.beginPath(); ctx.rect(0,0,S,S); ctx.clip();
      const glow = ctx.createRadialGradient(i%2 ? 52 : 138, 105, 6, 94, 84, 125);
      glow.addColorStop(0, '#bea68c'); glow.addColorStop(.52, '#68635b'); glow.addColorStop(1, '#26333a');
      rect(0,0,S,S,glow);
      rect(0,140,S,52,'#363634');
      if (i%3) {
        const left = i%2 ? 105 : 28;
        rect(left,52,58,45,'#443e38'); rect(left+3,55,52,39,'#b4aca0');
        rect(left+7,59,44,31,'#5e7370'); rect(left+7,79,44,11,'#49524c');
        const lamp = i%2 ? 49 : 139;
        rect(lamp-2,105,4,39,'#403937');
        ctx.fillStyle = '#f4d9ac'; ctx.beginPath();
        ctx.moveTo(lamp-10,88); ctx.lineTo(lamp+10,88); ctx.lineTo(lamp+16,112); ctx.lineTo(lamp-16,112); ctx.fill();
      }
      for (const edge of [-1,1]) {
        const w = 19 + ((i*23 + 11*edge + 51) % 45);
        for (let j=0;j<w;j++) {
          const b = Math.round((i%3===1 ? 108 : 151) + 28*Math.sin(j*.52) + 9*Math.sin(j*1.1));
          rect(edge<0 ? j : S-j-1,0,1,S,'rgb('+b+','+(b-4)+','+(b-15)+')');
        }
      }
      const shade = [12,54,26,96,32,145,8,74][i];
      for (let y=0;y<shade;y+=6) {
        rect(0,y,S,5,'#b7b0a3'); rect(0,y+4,S,2,'#6d6960');
      }
      rect(0,0,S,11,'#353c3e');
      ctx.restore();
      const pane = new THREE.PlaneGeometry(), uv = pane.attributes.uv;
      for (let j=0;j<uv.count;j++) uv.setXY(j,(col+.01+.98*uv.getX(j))/4,(1-row+.01+.98*uv.getY(j))/2);
      apartmentPanes.push(pane);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = Math.min(4, ANISO);
    const mat = M.apartmentWindows = new THREE.MeshStandardMaterial({
      map, vertexColors:true, roughness:.18, metalness:.08, envMapIntensity:.83,
    });
    // El fondo se desplaza detrás de los montantes. El color por vértice
    // guarda la iluminación nocturna, sin otro plano aditivo por ventana.
    mat.onBeforeCompile = sh => {
      sh.uniforms.uNightWindow = { get value() { return M.winGlow.opacity; } };
      sh.vertexShader = 'varying vec3 vPaneEye;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 paneNormal = mat3(modelMatrix) * normal;
        vec3 paneEye = cameraPosition - (modelMatrix * vec4(position,1.)).xyz;
        vPaneEye = vec3(dot(paneEye,cross(vec3(0.,1.,0.),paneNormal)), paneEye.y, dot(paneEye,paneNormal));`);
      sh.fragmentShader = 'uniform float uNightWindow; varying vec3 vPaneEye;\n' + sh.fragmentShader
        .replace('#include <map_fragment>', `
          vec2 grid = vec2(4.,2.);
          vec2 tileUV = vMapUv * grid;
          vec2 room = fract(tileUV) - .18 * vPaneEye.xy / max(.01, vPaneEye.z);
          vec2 reveal = abs(room-.5);
          float occlusion = 1. - .85 * smoothstep(.38,.54,max(reveal.x,reveal.y));
          vec3 fabric = texture2D(map,(floor(tileUV)+clamp(room,.018,.982))/grid).rgb * occlusion;
          diffuseColor.rgb *= vec3(.017,.034,.046) + fabric * vec3(.36,.4,.42);
          totalEmissiveRadiance += vColor.rgb * (.035 + fabric * 2.65) * uNightWindow;
        `).replace('#include <color_fragment>', '');
    };
    mat.customProgramCacheKey = () => 'eco-apartment';
  }
  return B.apartmentWindows ??= new Batch(M.apartmentWindows, { cast:false, far:650 });
}

class Kit {
  constructor(B, x, y, z, ry) { this.B = B; this.base = mtx(x, y, z, 0, ry, 0); this.cur = this.base; this.solids = []; this.regions = []; this.rooms = []; }
  bx(bat, x0, x1, y0, y1, z0, z1, col, uv, kind) {
    const m = mtx((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, Math.max(0.002, x1 - x0), Math.max(0.002, y1 - y0), Math.max(0.002, z1 - z0)).premultiply(this.cur);
    // Las terminaciones de piso son láminas de 6 a 16 mm. Las mesas,
    // escalones y marcos conservan el acabado de carpintería.
    if (bat === this.B.wood && this.B.parquet && x1-x0 >= 1.3 && z1-z0 >= 1.3 &&
        y1-y0 >= .00599 && y1-y0 <= .01601) {
      bat = this.B.parquet;
      uv = undefined;
    }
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
    const interior = spec => this.B.interiorPlaster && spec?.b === this.B.plaster
      ? { ...spec, b: this.B.interiorPlaster } : spec;
    const inside = interior(sk.both || sk.int);
    for (const [p0, p1, h0, h1] of pieces) {
      P(p0, p1, h0, h1, q0, q1, null, 'wall');
      if (sk.both) P(p0, p1, h0, h1, q0, q1, inside, null);
      else { const sd = sk.side; P(p0, p1, h0, h1, sd > 0 ? c : q0, sd > 0 ? q1 : c, sk.ext, null); P(p0, p1, h0, h1, sd > 0 ? q0 : c, sd > 0 ? c : q1, inside, null); }
    }
    // Zócalos y tapajuntas sobre el lado interior, interrumpidos en
    // cada puerta. En las fachadas altas, cada hilera tiene su piso.
    const levels = new Set(ops.filter(o=>o.curtain && o.y1-o.y0>=2).map(o=>o.y0-.85));
    if (deco.floor !== undefined) levels.add(deco.floor);
    if (sk.both && y1-y0>2.35 && y1-y0<4.5) levels.add(y0);
    for (const level of levels) {
      const openings=ops.filter(o=>o.y0<=level+.09 && o.y1>level+.11);
      for (const side of sk.both ? [-1,1] : [-sk.side]) {
        const q=c+side*t/2, edge=(h,d)=>side>0?[q+h,q+d]:[q-d,q-h];
        const run=(l,r)=>{
          if (r-l<.075) return;
          P(l,r,level+.011,level+.132,...edge(0,.034),{b:this.B.paintFlat,c:0x756658});
          P(l,r,level+.128,level+.154,...edge(0,.045),{b:this.B.paintFlat,c:0xcdbca5});
        };
        let start=a0;
        for(const op of openings){run(start,op.a0);start=op.a1;}
        run(start,a1);
      }
    }
    for (const o of ops) this.opening(axis, c, t, o, sk.both ? 0 : sk.side, deco);
  }
  opening(axis, c, t, o, side, deco) {
    const B = this.B, trim = deco.trim ?? 0xf0ede6;
    const P = (p0, p1, h0, h1, q0, q1, bat, col, uv, kind) => axis === 'x' ? this.bx(bat, p0, p1, h0, h1, q0, q1, col, uv, kind) : this.bx(bat, q0, q1, h0, h1, p0, p1, col, uv, kind);
    const q0 = c - t / 2, q1 = c + t / 2, fr = 0.07;
    if (o.t === 'win') {
      const pane = axis==='x' ? this.wb(o.a0-.32,o.a1+.32,o.y0,o.y1,q0-.2,q1+.2)
        : this.wb(q0-.2,q1+.2,o.y0,o.y1,o.a0-.32,o.a1+.32);
      (this.windowBoxes ??= []).push(pane);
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
        if (o.curtain) {
          const rail = ii-sd*.127;
          P(o.a0-.38,o.a1+.38,o.y1+.187,o.y1+.213,rail-.015,rail+.015,B.paintFlat,0x55412a);
          for (const edge of [-1,1]) foldedCurtain(this,axis,sd,ii,o,edge);
        }
      }
    } else {
      P(o.a0 - 0.07, o.a0, o.y0, o.y1 + 0.07, q0 - 0.015, q1 + 0.015, B.paintFlat, trim);
      P(o.a1, o.a1 + 0.07, o.y0, o.y1 + 0.07, q0 - 0.015, q1 + 0.015, B.paintFlat, trim);
      P(o.a0 - 0.07, o.a1 + 0.07, o.y1, o.y1 + 0.08, q0 - 0.015, q1 + 0.015, B.paintFlat, trim);
      if (o.t === 'door') {
        const inS = side ? -side : 1, f0 = inS > 0 ? q1 : q0;
        const leaf = (hinge, wdt, dir) => {
          const L0 = inS > 0 ? f0 : f0 - wdt, L1 = inS > 0 ? f0 + wdt : f0, ha = dir > 0 ? hinge : hinge - 0.05;
          const paint = o.leaf ?? 0x7a4a2a;
          if (o.glazed) {
            P(ha+.017,ha+.033,o.y0+.09,o.y1-.075,L0+.04,L1-.04,B.glassT);
            for (const p of [L0,L1-.052])
              P(ha,ha+.05,o.y0+.012,o.y1-.02,p,p+.052,B.paintFlat,paint);
            for (const [h,thickness] of [[o.y0+.012,.107],[o.y0+1.052,.051],[o.y1-.092,.072]])
              P(ha,ha+.05,h,h+thickness,L0+.052,L1-.052,B.paintFlat,paint);
            const handle = inS > 0 ? L1-.094 : L0+.094;
            for (const p of [ha-.045,ha+.068]) P(p,p+.027,o.y0+.864,o.y0+1.311,handle-.016,handle+.016,B.chrome);
            for (const h of [.915,1.22]) P(ha-.041,ha+.092,o.y0+h,o.y0+h+.023,handle-.012,handle+.012,B.chrome);
            return;
          }
          P(ha, ha + 0.05, o.y0 + 0.01, o.y1 - 0.02, L0, L1, B.wood, paint, 0.6);
          // Moldura sobre los dos lados de la hoja abierta y picaporte
          // de palanca a la altura de la mano.
          if (wdt > .52 && o.y1-o.y0 > 1.6) {
            for (const [bottom,top] of [[o.y0+.18,o.y0+.92],[o.y0+1.16,o.y1-.15]]) {
              P(ha-.009,ha+.059,bottom,top,L0+.121,L1-.121,B.paintFlat,fabricTone(paint,.43));
              P(ha-.018,ha+.068,bottom+.03,top-.03,L0+.151,L1-.151,B.wood,fabricTone(paint,1.16),.6);
            }
          }
          const kq = inS > 0 ? L1 - .09 : L0 + .09;
          P(ha-.02,ha+.07,o.y0+.956,o.y0+1.116,kq-.035,kq+.035,B.paintFlat,0x8f7954);
          P(ha-.069,ha+.119,o.y0+1.035,o.y0+1.066,kq-.017,kq+.017,B.chrome);
          for (const p of [ha-.068,ha+.096])
            P(p,p+.022,o.y0+1.035,o.y0+1.066,kq-(inS>0 ? .13 : .015),kq+(inS>0 ? .015 : .13),B.chrome);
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
    const light = B.winGlow && rng() < .55 ? (rng() < .2 ? 0x8aa6ff : rng() < .6 ? 0xffb868 : 0xffe2b8) : 0;
    const q = e + side * .051, px = axis === 'x' ? a : q, pz = axis === 'x' ? q : a;
    const site = this.w(px,y,pz), variant = Math.floor(8 * h1(site.x + site.y * 5 + site.z * 7));
    const panes = apartmentWindows(B);
    this.g(panes, apartmentPanes[variant], px, y, pz, w, h, 1, light, 0, 0,
      axis === 'x' ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2);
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
// El telar y la tapicería se comparten entre edificios. Los detalles se
// descartan por sectores, no con una llamada de dibujo por mueble.
function upholstery(B) {
  if (!M.upholstery) {
    M.upholstery = M.char.clone();
    M.upholstery.side = THREE.DoubleSide;
    M.upholstery.roughness = .93;
    M.upholstery.normalScale.set(.45, .45);
  }
  return B.upholstery ??= new Batch(M.upholstery, { chunk: 52, far: 68, uv: 1.8 });
}
function rugBatch(B) {
  if (!M.rug) {
    const cv = document.createElement('canvas');
    cv.width = 768; cv.height = 512;
    const ctx = cv.getContext('2d');
    const rect = (m, color) => { ctx.fillStyle = color; ctx.fillRect(m,m,768-2*m,512-2*m); };
    const diamond = (x,y,r,ink) => {
      ctx.fillStyle = ink; ctx.beginPath();
      ctx.moveTo(x-r,y); ctx.lineTo(x,y-r); ctx.lineTo(x+r,y); ctx.lineTo(x,y+r); ctx.closePath(); ctx.fill();
    };
    const ink = '#3a3730', linen = '#fcf4df', clay = '#a48b6e';
    rect(0,ink); rect(5,linen); rect(9,clay); rect(14,ink); rect(40,linen); rect(44,ink); rect(48,'#c9bda5');
    for (const y of [27,485]) for (let x=27;x<760;x+=24) diamond(x,y,9,linen);
    for (const x of [27,741]) for (let y=51;y<472;y+=24) diamond(x,y,9,linen);
    for (let i=-3;i<=3;i++) for (let j=-2;j<=2;j++) {
      const x=384+i*89, y=256+j*80;
      diamond(x,y,38,ink); diamond(x,y,34,linen);
      diamond(x,y,24,(i+j)%2 ? clay : '#736f61'); diamond(x,y,11,ink); diamond(x,y,6,linen);
    }
    for (const [r,c] of [[149,ink],[142,clay],[131,linen],[119,ink],[104,clay],[89,ink],[79,linen],[67,clay],[47,ink],[34,linen],[23,ink]]) diamond(384,256,r,c);
    for (let i=0;i<768;i+=2) {
      ctx.fillStyle = 'rgba(25,16,12,.13)'; ctx.fillRect(i,0,1,512);
      ctx.fillStyle = 'rgba(248,230,182,.14)'; ctx.fillRect(0,i,768,1);
    }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = ANISO;
    M.rug = new THREE.MeshStandardMaterial({ map, vertexColors:true, roughness:1, normalMap:T.fabric.nmap, normalScale:new THREE.Vector2(.5,.5) });
  }
  return B.rug ??= new Batch(M.rug, { cast:false, chunk:64, far:85 });
}
const fabricTone = (color, gain) => new THREE.Color(color).multiplyScalar(gain);
function cushion(K,w,h,d,x,y,z,col,angle=0,tilt=0) {
  const r = Math.min(w,h,d)*.38;
  const geo = new RoundedBoxGeometry(w,h,d,1,r);
  // Leve abombamiento del relleno, con esquinas comprimidas.
  const p = geo.attributes.position;
  for (let i=0;i<p.count;i++) {
    const u=p.getX(i), v=p.getY(i), t=p.getZ(i), edge=1-4*u*u/(w*w);
    p.setXYZ(i,u,v*(1+.045*edge),t*(1+.068*edge));
  }
  K.g(upholstery(K.B),geo,x,y,z,1,1,1,col,undefined,angle,0,tilt);
}
function foldedCurtain(K,axis,sd,ii,o,edge) {
  const drop = o.y1-o.y0>=2 ? .75 : .25;
  const height=o.y1-o.y0+drop+.19, center=(edge<0 ? o.a0-.105 : o.a1+.105), mid=o.y1+.19-height*.5;
  const g=new THREE.PlaneGeometry(.43,height,18,3), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), y=p.getY(i), t=.5-y/height;
    const fold=Math.sin(x*61+.36*t), gather=.32*Math.sin(t*3.1);
    p.setXYZ(i,x*(1-gather)+edge*gather*.24,y+.012*t*fold,(.032+.012*t)*fold);
  }
  g.computeVertexNormals();
  const offset=ii-sd*.125;
  K.g(upholstery(K.B),g,axis==='x'?center:offset,mid,axis==='x'?offset:center,1,1,1,fabricTone(o.curtain,.78),0,0,axis==='x'?0:-Math.PI/2);
}
const FURN = {
  sofa(K, w = 2.1, col = pick(FABRIC)) {
    const B = K.B, d = 0.92, lt = new THREE.Color(col).multiplyScalar(1.12);
    K.bx(null, -w / 2, w / 2, 0, 0.84, -d / 2, d / 2, 0, 0, 'furn');
    const cloth = upholstery(B), base = fabricTone(col,.68);
    for (const s of [-1,1]) for (const f of [-1,1])
      K.g(B.wood, new THREE.CylinderGeometry(.041,.029,.15,7),s*(w/2-.108),.075,f*.348,1,1,1,0x453323,.65,0,0,-s*.12);
    cushion(K,w-.018,.224,.865,0,.245,0,base);
    cushion(K,w-.074,.53,.16,0,.575,-.363,base,-.074);
    for (const s of [-1,1]) cushion(K,.183,.354,.85,s*(w/2-.095),.478,.012,col);
    const n=w>2.3?3:w>1.5?2:1, cw=(w-.365)/n;
    for (let i=0;i<n;i++) {
      const cx=(i-(n-1)*.5)*cw;
      cushion(K,cw-.009,.145,.716,cx,.424,.081,col);
      cushion(K,cw-.002,.448,.19,cx,.686,-.207,lt,-.177,(i%2?1:-1)*.022);
      K.bx(cloth,cx-cw*.44,cx+cw*.44,.453,.46,.44,.452,base);
    }
    if (rng()<.6) cushion(K,.354,.327,.16,-w/2+.38,.66,-.009,pick(FABRIC),-.19,.24);
    if (w>1.45) cushion(K,.368,.312,.153,w/2-.376,.65,-.001,0xb47745,-.18,-.22);
  },
  armchair(K, col) { FURN.sofa(K, 0.95, col); },
  coffeeTable(K, w = 1.1, d = 0.6) {
    const B = K.B, wc = pick([0x6b4a32, 0x3a2a20, 0x8a6a4a]);
    K.bx(null, -w / 2, w / 2, 0, 0.44, -d / 2, d / 2, 0, 0, 'furn');
    K.bx(B.wood, -w / 2, w / 2, 0.4, 0.44, -d / 2, d / 2, wc, 0.6);
    K.bx(B.wood, -w / 2 + 0.06, w / 2 - 0.06, 0.1, 0.13, -d / 2 + 0.06, d / 2 - 0.06, wc, 0.6);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.bx(B.wood, sx * (w / 2 - 0.08) - 0.025, sx * (w / 2 - 0.08) + 0.025, 0, 0.4, sz * (d / 2 - 0.08) - 0.025, sz * (d / 2 - 0.08) + 0.025, wc, 0.6);
    const book=pick(BOOKS), cup=pick([0xe8e0d0, 0x3a6a8a, 0x8a3a2a]);
    K.bx(B.paintFlat,-.2,.12,.44,.473,-.12,.12,book);
    K.bx(B.paintFlat,-.19,.121,.445,.468,-.116,.121,0xece2ca);
    K.g(B.paintFlat,BOXG,-.04,.489,.009,.229,.031,.183,0x375264,0,0,.26);
    K.g(B.plastic,CYL,.279,.505,.05,.057,.13,.057,cup);
    K.g(B.paintFlat,CYL,.279,.571,.05,.049,.003,.049,0x39271d);
    K.g(B.plastic,new THREE.TorusGeometry(.036,.008,5,12),.343,.508,.05,1,1,1,cup);
  },
  chair(K, wc = 0x6b4a32) {
    const B = K.B;
    K.bx(B.wood, -0.22, 0.22, 0.43, 0.47, -0.2, 0.22, wc, 0.6);
    for (const x of [-.192,-.085,0,.085,.192]) {
      const width=Math.abs(x)>.15?.043:.025;
      K.g(B.wood,BOXG,x,.689,-.209,width,.47,.033,wc,.65,-.088);
    }
    K.bx(B.wood,-.219,.219,.862,.954,-.258,-.213,wc,.65);
    K.bx(upholstery(B),-.205,.205,.47,.508,-.178,.21,0x90745c);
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
      if (cw>.48 && d>=.76) {
        const z=side*(d*.5-.188);
        K.bx(upholstery(B),cx-.201,cx+.201,.78,.785,z-.162,z+.162,0xa68a64);
        K.g(B.plastic,new THREE.CylinderGeometry(.117,.088,.021,18),cx,.796,z,1,1,1,0xe7e1d3);
        K.g(B.plastic,new THREE.CylinderGeometry(.087,.087,.004,18),cx,.808,z,1,1,1,0xc5c4b6);
        for(const dir of [-1,1]) K.bx(B.chrome,cx+dir*.149-.007,cx+dir*.149+.007,.786,.791,z-.084,z+.084);
        if (w>2) {
          K.g(B.glassT, new THREE.CylinderGeometry(.039,.032,.104,10,1,true),cx+.16,.839,z-side*.133);
          K.g(B.glassT,CYL,cx+.16,.791,z-side*.133,.033,.01,.033);
        }
      }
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
    const ivory = 0xe9e3d4;
    cushion(K,w-.04,.21,l-.032,0,.44,0,ivory);
    cushion(K,w+.045,.14,l-.47,0,.545,.24,col);
    cushion(K,w+.02,.073,.215,0,.625,-l/2+.59,ivory);
    for (const side of [-1,1]) {
      cushion(K,.074,.243,l-.53,side*(w/2-.012),.452,.246,fabricTone(col,.69));
      K.bx(B.wood,side*w/2-.023,side*w/2+.023,0,1.095,-l/2-.074,-l/2+.04,wc,.6);
    }
    const np = w>1.1?2:1;
    for(let i=0;i<np;i++){
      const cx=(i-(np-1)/2)*w*.48;
      cushion(K,w*.441,.404,.134,cx,.748,-l/2+.142,ivory,-.24);
      cushion(K,w*.405,.17,.37,cx,.622,-l/2+.313,0xfff9ef,.095);
    }
    // Pie de cama tejido, con franjas que siguen la caída del género.
    const runner=upholstery(B), band=fabricTone(col,.36);
    cushion(K,w+.112,.049,.394,0,.646,l/2-.32,band);
    for (const side of [-1,1]) {
      const x=side*(w/2+.037), z=l/2-.32;
      K.bx(runner,x-.018,x+.018,.274,.647,z-.185,z+.185,band);
      for (const k of [-1,1]) {
        const a=z+k*.136;
        if (side===1) K.bx(runner,-w/2-.026,w/2+.026,.671,.674,a-.009,a+.009,ivory);
        K.bx(runner,x-.019,x+.019,.274,.646,a-.009,a+.009,ivory);
      }
    }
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
    for (let i=0; i<n; i++) {
      const x0=-w/2+i*w/n, x1=x0+w/n, cx=(x0+x1)*.5;
      K.bx(B.paintFlat,x0+.01,x1-.01,.12,.86,.27,.29,cab);
      K.bx(B.paintFlat,x0+.057,x1-.057,.18,.717,.289,.292,fabricTone(cab,.73));
      K.bx(B.paintFlat,x0+.01,x1-.01,.727,.736,.29,.295,0x424038);
      K.bx(B.chrome,cx-.082,cx+.082,.78,.795,.308,.321);
      for(const dir of [-1,1]) K.bx(B.chrome,cx+dir*.067-.009,cx+dir*.067+.009,.78,.795,.29,.32);
    }
    K.bx(B.concrete, -w / 2 - 0.02, w / 2 + 0.02, 0.88, 0.93, -d / 2, d / 2 + 0.02, pick([0x3a3836, 0xe8e4dc, 0x6a645c]), 0.5);
    if (w > 1.6) {
      K.bx(B.chrome, -w / 2 + 0.3, -w / 2 + 0.85, 0.9, 0.935, -0.2, 0.18);
      K.bx(B.rubber, -w / 2 + 0.34, -w / 2 + 0.81, 0.92, 0.94, -0.16, 0.14);
      const sx=-w/2+.57;
      K.g(B.chrome,new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0,0,0),new THREE.Vector3(0,.268,0),new THREE.Vector3(0,.33,.095),new THREE.Vector3(0,.26,.196)
      ]),12,.017,7),sx,.927,-.235);
      K.g(B.chrome,CYL,sx,.953,-.235,.031,.041,.031);
      if(w>2.2) {
        const bx=.072;
        K.bx(B.wood,bx-.215,bx+.215,.932,.968,-.147,.19,0xb79461,.45);
        for(const [ax,az,cc] of [[-.088,-.024,0xa6321b],[.049,.054,0x819335],[.077,-.068,0x942719]]) {
          K.g(B.plastic,new THREE.SphereGeometry(.061,10,7),bx+ax,1.022,az,1,.947,1,cc);
          K.g(B.wood,CYL,bx+ax,1.083,az,.005,.023,.005,0x5a4b24);
        }
        for(let j=0;j<3;j++){
          const h=.164+.057*j, x=.24-j*.171;
          K.g(B.plastic,CYL,x,.934+h/2,-.233,.071,h,.071,0xdcd6c8);
          K.g(B.wood,CYL,x,.947+h,-.233,.073,.027,.073,0x82542c);
        }
      }
      if(w>2.8) {
        K.g(B.chrome,new THREE.CylinderGeometry(.135,.115,.174,20),w/2-.457,1.047,-.074);
        K.g(B.chrome,CYL,w/2-.457,1.143,-.074,.14,.015,.14);
        K.g(B.rubber,CYL,w/2-.457,1.166,-.074,.032,.036,.032);
        K.bx(B.rubber,w/2-.784,w/2-.574,1.07,1.1,-.103,-.05);
      }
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
    if (w<=.04 || d<=.04) return;
    K.bx(B.paintFlat,-w/2,w/2,.005,.017,-d/2,d/2,fabricTone(col,.45));
    if (w<1.8 || (w>d && d<2.6) || w>=5) {
      const cloth=upholstery(B);
      K.bx(cloth,-w/2,w/2,.017,.02,-d/2,d/2,col);
      for(const sign of [-1,1]) for(const edge of [.084,.146]) {
        const x=sign*w*(.5-edge);
        K.bx(cloth,x-.011,x+.011,.02,.022,-d/2,d/2,0xe0cfab);
      }
      return;
    }
    const tint=new THREE.Color(col).lerp(new THREE.Color(0xe2d0ad),.21);
    K.g(rugBatch(B),new THREE.PlaneGeometry(w,d),0,.02,0,1,1,1,tint,0,-Math.PI/2);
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
    const windowAt = (dx) => {
      const a=K.wb(dx-w/2,dx+w/2,-h/2,h/2,0,.05);
      return K.windowBoxes?.some(b=>a.minX<b.maxX && a.maxX>b.minX && a.minZ<b.maxZ && a.maxZ>b.minZ && a.minY<b.maxY && a.maxY>b.minY);
    };
    // Un cuadro puede coincidir con un vano cuando cambia la planta.
    if (windowAt(0)) return;
    K.bx(B.wood, -w / 2 - 0.05, w / 2 + 0.05, -h / 2 - 0.05, h / 2 + 0.05, 0, 0.035, fc, 0.6);
    K.bx(B.paintFlat,-w/2,w/2,-h/2,h/2,.035,.045,0xe7dfc8);
    const artIndex=(Math.floor(col/255)+Math.round(w*10))%6;
    K.g(B.art,artGeo(artIndex,w*.889,h*.856),0,0,.049);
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
    K.bx(B.hbrick,-w/2,w/2,.822,1.15,-.3,.28,0xffffff,.83);
    K.bx(B.rubber,-w*.31,w*.31,.076,.834,-.299,-.178);
    for(const side of [-1,1]){
      const x=side*w*.401;
      K.bx(B.hbrick,x-w*.099,x+w*.099,.07,.83,-.3,.28,0xffffff,.83);
      K.bx(B.concrete,x-.085,x+.085,.084,1.14,.278,.326,0xafa08b,.5);
      K.bx(B.concrete,x-.115,x+.115,.08,.207,.25,.366,0xc8bfad,.5);
    }
    K.bx(B.paintFlat,-w*.31,w*.31,.085,.113,-.18,.278,0x2f2823);
    K.bx(B.concrete, -w / 2 - 0.08, w / 2 + 0.08, 1.15, 1.25, -0.3, 0.36, 0xe8e4dc, 0.5);
    K.bx(B.concrete, -w / 2 - 0.05, w / 2 + 0.05, 0, 0.08, -0.3, 0.55, 0x8a857c, 0.5);
    for(let i=0;i<4;i++) K.g(B.bark,CYL,0,.185+.139*Math.floor(i/2),.077+(i%2)*.122,.072,.875,.072,0x795c48,.8,0,.11-i*.063,Math.PI/2);
    for(let i=-4;i<=4;i++) K.bx(B.paintFlat,i*.106-.009,i*.106+.009,.087,.319,.254,.274,0x191b1c);
    K.bx(B.paintFlat,-.459,.459,.26,.283,.255,.283,0x141517);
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
// Las hojas usan el atlas con recorte del arbolado y los pétalos, el
// lote de pintura. No se consume la secuencia de azar del mapa.
let windowFoliage, windowFlowers;
function flowerBox(K, x, y, z, width, color) {
  if (!windowFoliage) {
    const leaves = [], petals = [], center = new THREE.Vector3();
    for (let i=0; i<14; i++) {
      const p = new THREE.Vector3((i%7-3)*.136, .052+.07*h1(i), i<7 ? .097 : .018);
      leaves.push(card(.34,.34,0,p,new THREE.Euler(-.27-h1(i+2),h1(i+5)-.5,i*2.4),center));
    }
    windowFoliage = mergeGeometries(leaves,false);
    for (let i=0; i<17; i++) {
      const cx = (i%7-3)*.137+.064*(h1(i+35)-.5), cy = .04+h1(i+75)*.172;
      const cz = .17+(i%2)*.026, radius = .028+.026*h1(i);
      const tip = k => {
        const a = k*Math.PI/5+i, r = radius * (k%2 ? .47 : 1);
        return [cx+r*Math.cos(a),cy+r*Math.sin(a),cz-r*Math.sin(a)*.55];
      };
      for(let k=0;k<10;k++) petals.push(cx,cy,cz-.012,...tip(k),...tip(k+1));
    }
    windowFlowers = new THREE.BufferGeometry();
    windowFlowers.setAttribute('position',new THREE.Float32BufferAttribute(petals,3));
    windowFlowers.computeVertexNormals();
  }
  K.g(K.B.leaves,windowFoliage,x,y,z,width,1,1,0xcedeab);
  K.g(K.B.paintFlat,windowFlowers,x,y,z,width,1,1,color);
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
  const deco = { trim: 0xf0ede6, floor: F };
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
    K.bx(B.paintFlat,a-.646,a+.646,wy0-.112,wy0-.055,D/2+.015,D/2+.32,0x835438);
    flowerBox(K,a,wy0-.056,D/2+.18,1.2,pick(FLOWERS));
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
    deco.floor = F1;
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
    K.g(B.roof || B.tiles, roof, 0, hh + 0.05, 0, 1, 1, 1, new THREE.Color().setRGB(0.85 + rng() * 0.2, 0.85 + rng() * 0.15, 0.85 + rng() * 0.15), 0, 0, rr);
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
  // Zócalo y bajadas pluviales a escala de la fachada.
  for (const side of [-1, 1]) {
    const xFace = side * (W / 2 + 0.036), zPipe = D / 2 - 0.37;
    K.g(B.concrete, BOXG, xFace, 0.23, 0, 0.073, 0.54, D + 0.09, 0xa7a49a, 0.62);
    K.g(B.paintFlat, CYL, xFace + side * 0.045, (hh + 0.3) / 2, zPipe, 0.038, hh - 0.30, 0.038, 0x555a56);
    for (const h of [0.62, 2.4, hh - 0.3]) {
      K.g(B.paintFlat, CYL, xFace + side * 0.045, h, zPipe, 0.047, 0.038, 0.047, 0x727471);
    }
  }
  K.bx(null, -W / 2, W / 2, two ? CH2 : CH, top, -D / 2, D / 2, 0, 0, 'ceil');
  /* paredes internas */
  deco.floor = F;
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
  // Jardineras de obra bajo las ventanas y contraventanas con lamas.
  for (const a of fa) {
    if (Math.abs(a) < 4.5) continue;
    for (const floor of [F0, F1]) {
      const base = floor + 0.58;
      K.bx(B.wood, a - 0.85, a + 0.85, base - 0.18, base + 0.03, D / 2 + 0.04, D / 2 + 0.45, 0x875531, 0.88);
      K.bx(B.paintFlat, a - 0.89, a + 0.89, base, base + 0.065, D / 2 + 0.02, D / 2 + 0.47, 0x815137);
      flowerBox(K,a,base+.062,D/2+.31,1.63,a>0 ? 0xbb382e : 0xe79058);
    }
  }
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
  K.g(B.roof || B.tiles, roof, 0, WH + 0.05, 0, 1, 1, 1, 0x7a7a7a, 0);
  const gable = new THREE.ExtrudeGeometry(tri(W, rh), { depth: D - 0.02, bevelEnabled: false }); gable.translate(0, 0, -(D - 0.02) / 2);
  K.g(B.wood, gable, 0, WH, 0, 1, 1, 1, red, 0.6);
  K.bx(B.wood, -W / 2 + t, W / 2 - t, WH - 0.04, WH, -D / 2 + t, D / 2 - t, 0x6a4a30, 0.6);
  K.bx(null, -W / 2, W / 2, WH, WH + rh * 0.55, -D / 2, D / 2, 0, 0, 'ceil');
  /* fardos de heno y cajones */
  const bundle = new RoundedBoxGeometry(1.2,.55,.90,1,.047);
  const bale = (bx,by,bz,rot) => K.at(bx,F+by,bz,rot,() => {
    K.bx(null,-.6,.6,0,.55,-.45,.45,0,0,'furn');
    K.g(B.straw,bundle,0,.275,0,1,1,1,0xc7b084,.9);
    for (const cx of [-.29,.29]) {
      K.g(B.paintFlat,BOXG,cx,.552,0,.014,.009,.867,0x80765e);
      for (const side of [-1,1]) K.g(B.paintFlat,BOXG,cx,.276,side*.447,.014,.528,.009,0x80765e);
    }
  });
  for (const z of [-6,-2,2,6]) {
    K.g(B.wood,BOXG,0,WH-.65,z,W-.35,.19,.24,0x7b644b,.67);
    for (const side of [-1,1]) {
      K.g(B.wood,BOXG,side*5.62,3.06,z,.19,5.74,.23,0x7e6247,.65);
      K.g(B.wood,BOXG,side*5.25,WH-1.02,z,.17,1.15,.21,0x826a4c,.66,0,0,side*-.71);
    }
    K.g(B.paintFlat,CYL,0,WH-.87,z,.014,.30,.014,0x4a4f48);
    K.g(B.paintFlat,new THREE.CylinderGeometry(.13,.27,.14,12,1,true),0,WH-1.04,z,1,1,1,0x4f554e);
    K.g(B.plastic,CYL,0,WH-1.108,z,.16,.024,.16,0xddcfad);
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3 - (i % 2); j++) bale(-4.2, j * 0.55, -6.5 + i * 1.0, 1);
  for (let i = 0; i < 5; i++) bale(4.3, 0, -7 + i * 1.3, 1);
  for (let i = 0; i < 3; i++) bale(4.3, 0.55, -6.4 + i * 1.3, 1);
  for (const [cx,cz] of [[-4.5,3.5],[-3.6,3.5],[-4.1,4.4]]) K.at(cx,F,cz,0,() => {
    K.bx(null,-.4,.4,0,.8,-.4,.4,0,0,'furn');
    for (let slat=0;slat<6;slat++) {
      const level=slat*.13+.069;
      K.g(B.wood,BOXG,0,level,0,.778,.122,.778,slat%2?0xaa855d:0x9a7553,.65);
    }
    for (const side of [-1,1]) for(const z of [-.381,.381]) {
      K.g(B.wood,BOXG,side*.321,.401,z,.067,.8,.036,0x84674c,.69);
      K.g(B.wood,BOXG,side*.321,.795,0,.07,.028,.81,0x84674c,.69);
    }
  });
  K.room(-W / 2 + t, W / 2 - t, -D / 2 + t, D / 2 - t, F, [K.w(0, F, D / 2 + 2.5), K.w(0, F, D / 2 - 1.5)], 'galpón').lane = false;
  const sp = K.spots(K.rooms[0], 3, 0, 0.6);
  return { solids: K.solids, regions: K.regions, spots: sp, foot: K.wb(-W / 2, W / 2, 0, 1, -D / 2, D / 2) };
}
export function addSilo(B, x, y, z, r = 3, h = 13) {
  const K = new Kit(B, x, y - 1, z, 0);
  const skin = B.metalSkin || B.carPaint;
  const footing = new THREE.CylinderGeometry(r + .13, r + .16, .45, 32);
  K.g(B.concrete, footing, 0, 1.02, 0, 1, 1, 1, 0xa8a298, .58);
  const rows = Math.ceil(h / .43), profile = [];
  for (let i = 0; i <= rows; i++) {
    const height = h * i / rows;
    profile.push(new THREE.Vector2(r + .024, height));
    if (i < rows) profile.push(new THREE.Vector2(r - .015, height + .06), new THREE.Vector2(r + .012, height + .14));
  }
  const panels = new THREE.LatheGeometry(profile, 48);
  const uv = panels.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 6);
  K.g(skin, panels, 0, 0, 0, 1, 1, 1, 0xaeb2a9, 0);
  for (const height of [1.39, h*.38, h*.68, h-.04])
    K.g(B.paintFlat, new THREE.TorusGeometry(r+.017,.027,5,44), 0,height,0,1,1,1,0x74756b,0,Math.PI/2);
  const roof = new THREE.ConeGeometry(r*1.035,r*.79,32,1,true);
  K.g(skin, roof, 0, h+r*.39, 0, 1, 1, 1, 0xbab6a5, .52);
  K.g(B.paintFlat, CYL, 0,h+r*.77,0,.22,.13,.22,0x6d6d60);
  // Portilla de inspección y escalera con aros de seguridad.
  const rungs = h - 1.55;
  for (const leg of [-.22,.22]) K.g(B.paintFlat,CYL,r+.18,1.10+rungs*.5,leg,.035,rungs,.035,0x4b504b);
  for (let step=1;step*.33<rungs;step++) {
    const level = 1.1+step*.33;
    K.g(B.chrome,CYL,r+.18,level,0,.017,.435,.017,undefined,0,Math.PI/2);
    if (step%5===0) K.g(B.paintFlat,new THREE.TorusGeometry(.36,.018,5,16,Math.PI),r+.18,level,0,1,1,1,0x686d63,0,Math.PI/2,0,Math.PI/2);
  }
  K.g(B.paintFlat,BOXG,.84,1.51,r-.005,.63,.71,.071,0x575d54);
  K.g(skin,BOXG,.84,1.51,r+.039,.55,.61,.045,0x8d9285);
  K.g(B.chrome,CYL,1.03,1.5,r+.086,.026,.11,.026,undefined,0,0,Math.PI/2);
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
  // Una sola transformación inclina casco, aparejo y vela sobre la playa.
  const frame = mtx(x, y + 0.09, z, 0, ang, 0).multiply(mtx(0, 0, 0, -0.065, 0, 0.23));
  const v = (a) => new THREE.Vector3(...a);
  function timber(a, b, width, height, color, rope = false) {
    const p = v(a), q = v(b), axis = q.clone().sub(p);
    const len = axis.length();
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.normalize());
    const local = new THREE.Matrix4().compose(p.lerp(q, 0.5), rotation, new THREE.Vector3(width, height, len + 0.025));
    (rope ? B.paintFlat : B.wood).add(BOXG, frame.clone().multiply(local), color, rope ? 0 : 0.52);
  }
  const hull = (side, t, f) => {
    const width = 2.21 * (1 - 0.38 * t * t - 0.59 * Math.max(0, t) ** 3);
    return [side * width * (0.11 + 0.89 * Math.sin(f * 1.42)), 2.14 * f + 0.57 * t * t - 0.28, t * 5.45];
  };
  timber([0, -0.15, -5.4], [0, -0.15, 5.45], 0.39, 0.39, 0x755a45);
  for (let i = -7; i <= 7; i++) {
    const t = i / 7;
    if (i % 2 === 0 || i === -7) timber(hull(-1, t, 0.72), hull(1, t, 0.72), 0.16, 0.18, 0x967159);
    for (const side of [-1, 1]) {
      const broken = side < 0 && i >= -4 && i <= -2;
      for (let j = 0; j < (broken ? 3 : 4); j++) {
        const rib = (f) => { const p = hull(side, t, f); p[0] *= 0.94; return p; };
        timber(rib(j / 4), rib((j + 1) / 4), 0.15, 0.15, 0x775342);
      }
      if (i === 7) continue;
      for (let j = 0; j <= 8; j++) {
        if (broken && j >= 4 + (i + 4) % 2) continue;
        const f = (j + 0.5) / 9;
        const color = j === 7 ? 0x497375 : j === 8 ? 0xf1d9b4 : [0xc08a65, 0x9b745a, 0xbda484][(j + i + 9) % 3];
        timber(hull(side, t, f), hull(side, t + 1 / 7, f), 0.115, 0.228, color);
      }
    }
  }
  for (let j = 0; j < 9; j++) {
    const f = (j + 0.5) / 9;
    timber(hull(-1, -1, f), hull(1, -1, f), 0.12, 0.23, 0xab8166);
  }
  const mast = (h) => [-0.13 * h, h, 1.32 - h * 0.08];
  timber(mast(0), mast(7.7), 0.21, 0.21, 0x886243);
  timber([-0.91, 7.07, -2.8], [-0.91, 7.07, 1.54], 0.12, 0.12, 0x8f6948);
  for (const s of [-1, 1]) timber(mast(7.5), hull(s, 0.57, 1), 0.032, 0.032, 0x4b4134, true);
  timber(mast(7.5), hull(1, -1, 1), 0.034, 0.034, 0x4b4134, true);
  // Lona rasgada, con volumen y reverso para ambos lados de la costa.
  const sail = new THREE.PlaneGeometry(1, 1, 22, 9);
  const { position, uv } = sail.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i);
    const tear = h1(Math.round(22 * u) + 17) * 0.84 * v ** 8;
    position.setXYZ(i, -0.91 + 0.47 * v - 0.68 * Math.sin(Math.PI * u) * Math.sin(2.41 * v),
      7.07 - v * (3.64 - u * 1.85) + tear, 0.87 - u * (3.35 + v * 0.41));
  }
  sail.computeVertexNormals();
  B.paintFlat.add(sail, frame, 0xdbc9a7);
  const idx = sail.index.array;
  for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  sail.computeVertexNormals();
  B.paintFlat.add(sail, frame, 0xd5c5a9);
}
/* ---------- jardín de la mansión (isla): bodega en el sótano, pasadizo secreto, quincho y pileta ---------- */
// Los dos vasos comparten materiales y lotes con los detalles de la calle.
export function addFountainWater(B, x, y, z) {
  for (const [h, radius, inner] of [[0.585, 3, 0.45], [2.23, 1.2, 0.19]]) {
    const surface = new THREE.RingGeometry(inner, radius, 80, 28);
    const pos = surface.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i), b = pos.getY(i);
      pos.setZ(i, 0.008 * Math.sin(17 * Math.hypot(a, b) + Math.cos(b * 5)) + 0.005 * Math.sin(a * 15 + b * 23));
    }
    surface.computeVertexNormals();
    B.carPaint.add(surface, mtx(x, y + h, z, -Math.PI / 2), 0x4e989c);
    B.concrete.add(new THREE.TorusGeometry(radius, 0.074, 8, 64), mtx(x, y + h, z, Math.PI / 2), 0x978f80, 0.5);
  }
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, dx = Math.cos(a), dz = Math.sin(a);
    const pt = (r, h) => new THREE.Vector3(dx * r, h, dz * r);
    const arc = new THREE.QuadraticBezierCurve3(pt(1.24, 2.23), pt(1.66, 2.27), pt(2, 0.58));
    B.glassT.add(new THREE.TubeGeometry(arc, 12, 0.043, 5), mtx(x, y, z));
    B.carPaint.add(new THREE.TubeGeometry(arc, 12, 0.018, 4), mtx(x, y, z), 0xa0d3db);
    for (const r of [0.09, 0.21]) B.carPaint.add(new THREE.TorusGeometry(r, 0.013, 4, 18), mtx(x + 2 * dx, y + 0.596, z + 2 * dz, Math.PI / 2), 0xb9dcdb);
  }
}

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

// Perfil cerrado sin pies ni travesaños que sugieran una superficie de apoyo.
// Doce módulos de aluminio y sus uniones comparten un solo lote.
export function raceHoop() {
  const vertices=[], uv=[], indices=[];
  const profile=[[4.3,-.138],[4.35,-.224],[4.85,-.224],[4.9,-.138],
    [4.9,.138],[4.85,.224],[4.35,.224],[4.3,.138]];
  const trim=new THREE.BoxGeometry(.655,.112,.482);
  const sections=[];
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    const clamp=trim.clone().translate(4.6,0,0).rotateZ(a);
    const tex=clamp.attributes.uv;
    for (let j=0;j<tex.count;j++) tex.setXY(j,(2+252*tex.getX(j))/256,(2+24*tex.getY(j))/128);
    sections.push(clamp);
    for (let j=0;j<8;j++) {
      const face=j===1 || j===5, side=j===3 || j===7;
      const y=face ? 1 : side ? 58 : 88, span=face ? 52 : side ? 26 : 10;
      for (let k=0;k<=4;k++) {
        const angle=a+k*Math.PI/24, idx=vertices.length/3;
        for (let h=0;h<2;h++) {
          const [r,z]=profile[(j+h)%8];
          vertices.push(r*Math.cos(angle),r*Math.sin(angle),z);
          uv.push((1+254*k/4)/256,1-(y+span*h)/128);
        }
        if (k) indices.push(idx-2,idx,idx+1,idx-2,idx+1,idx-1);
      }
    }
  }
  const hoop=new THREE.BufferGeometry();
  hoop.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  hoop.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  hoop.setIndex(indices); hoop.computeVertexNormals();
  sections.push(hoop);
  return mergeGeometries(sections,false);
}
// Albedo y máscara de emisión de un módulo. Las juntas y los tornillos
// siguen recibiendo luz del entorno aunque cambie la señal de carrera.
export function raceSignals() {
  const draw=(light,finish)=>{
    const cv=document.createElement('canvas'); cv.width=256; cv.height=128;
    const ctx=cv.getContext('2d');
    const rect=(x,y,w,h,col,power=0)=>{
      ctx.fillStyle=light ? 'rgb('+power+','+power+','+power+')' : col;
      ctx.fillRect(x,y,w,h);
    };
    rect(0,0,256,128,'#a2aaab');
    for (let i=0;i<2400;i++) {
      const x=h1(i*3)*256, y=h1(i*3+1)*128;
      rect(x,y,2+h1(i*3+2)*9,1,i%2?'#8b9697':'#b7bdb9');
    }
    for (const [y,h] of [[4,46],[61,20]]) {
      rect(0,y,256,h,'#293034');
      rect(4,y+2,248,h-4,'#55585a',232);
      rect(4,y+3,248,2,'#a5a697',255);
      rect(4,y+h-5,248,2,'#313838',163);
      for (let i=1;i<40;i++) rect(Math.round(4+6.2*i),y+4,1,h-8,'#414542',183);
      for (const x of [85,170]) rect(x,y,2,h,'#252a2b');
    }
    if (finish) {
      for (let i=0;i<4;i++) for (let j=0;j<2;j++) {
        const white=(i+j)%2;
        rect(88+i*20,7+j*20,20,20,white?'#fff8e6':'#12171a',white?58:0);
      }
    }
    rect(0,100,256,28,'#434d50');
    rect(0,104,256,20,'#98a3a1');
    for (const x of [25,231]) {
      rect(x-12,106,24,16,'#253134');
      rect(x-8,108,16,11,'#d6d5c5');
      rect(x-4,111,8,5,'#6e7774');
    }
    const tex=new THREE.CanvasTexture(cv);
    if (!light) tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=ANISO;
    return tex;
  };
  const map=draw(false,false), mask=draw(true,false);
  const signal=(emissive,emissiveIntensity,finish=false)=>new THREE.MeshStandardMaterial({
    map:finish ? draw(false,true) : map, emissiveMap:finish ? draw(true,true) : mask,
    emissive,emissiveIntensity,metalness:.47,roughness:.43,toneMapped:false
  });
  // El difusor ámbar conserva el contraste con los próximos aros al sol.
  const next=signal(0xffd23f,1.95);
  next.color.setHex(0xffb31a);
  return {next,soon:signal(0xffffff,1.15),fin:signal(0x46f2e2,3.3,true)};
}

// Turbo de Carrera. El vértice del chevrón apunta hacia +Z local, en el
// sentido de avance. La base del bisel queda a la altura del camino.
let padPlate, padRubber;
export function racePads(transforms) {
  if (!padPlate) {
    const positions=[], uv=[], indices=[];
    const corners=(w,d,c)=>[[-w,-d+c],[-w,d-c],[-w+c,d],[w-c,d],[w,d-c],[w,-d+c],[w-c,-d],[-w+c,-d]];
    const top=corners(1.055,.505,.064), base=corners(1.1,.55,.084);
    for (const [x,z] of top) {
      positions.push(x,0,z);
      uv.push(.5+x/2.11,.5+z/1.01);
    }
    for (let i=1;i<7;i++) indices.push(0,i,i+1);
    for (let i=0;i<8;i++) {
      const k=positions.length/3, j=(i+1)%8;
      for (const side of [i,j]) {
        positions.push(top[side][0],0,top[side][1],base[side][0],-.08,base[side][1]);
        uv.push(side===i ? .1 : .9,.018,side===i ? .1 : .9,.001);
      }
      indices.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    padPlate=new THREE.BufferGeometry();
    padPlate.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    padPlate.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    padPlate.setIndex(indices); padPlate.computeVertexNormals();
    const paint=(light)=>{
      const cv=document.createElement('canvas'); cv.width=512; cv.height=256;
      const ctx=cv.getContext('2d');
      ctx.fillStyle=light ? '#000' : '#262a2b'; ctx.fillRect(0,0,512,256);
      if (!light) {
        ctx.fillStyle='#747879'; ctx.fillRect(3,4,506,248);
        ctx.fillStyle='#171a1b'; ctx.fillRect(10,11,492,234);
        // Relieve estriado y tornillos avellanados en los carriles laterales.
        for (let i=0;i<45;i++) {
          ctx.fillStyle='#34383a'; ctx.fillRect(39,15+i*5,434,3);
        }
        for (const x of [23,489]) for (const y of [25,128,231]) {
          for (const [rad,col] of [[9,'#080b0d'],[6,'#a2a5a3'],[3,'#333738']]) {
            ctx.fillStyle=col; ctx.beginPath(); ctx.arc(x,y,rad,0,2*Math.PI); ctx.fill();
          }
        }
      }
      ctx.fillStyle=light ? '#dfdfdf' : '#ec840d';
      for (const x of [17,483]) for (const y of [42,145]) ctx.fillRect(x,y,12,70);
      const chevron=(offset,height,col)=>{
        ctx.fillStyle=col; ctx.beginPath();
        ctx.moveTo(44,offset+99); ctx.lineTo(256,offset); ctx.lineTo(468,offset+99);
        ctx.lineTo(468,offset+99+height); ctx.lineTo(256,offset+height);
        ctx.lineTo(44,offset+99+height); ctx.closePath(); ctx.fill();
      };
      chevron(19,90,light ? '#f2f2f2' : '#ef941a');
      chevron(20,7,light ? '#fff' : '#ffd275');
      chevron(124,14,light ? '#b7b7b7' : '#d57a12');
      for (let i=0;i<4200;i++) {
        ctx.fillStyle=light ? 'rgba(0,0,0,.18)' : 'rgba(17,16,13,.23)';
        ctx.fillRect(h1(i*3)*512,h1(i*3+1)*256,1+h1(i*3+2)*4,1);
      }
      const texture=new THREE.CanvasTexture(cv);
      if (!light) texture.colorSpace=THREE.SRGBColorSpace;
      texture.anisotropy=ANISO;
      return texture;
    };
    padRubber=new THREE.MeshStandardMaterial({map:paint(false),emissiveMap:paint(true),
      emissive:0xffa015,emissiveIntensity:1.92,roughness:.72,metalness:.12,toneMapped:false});
  }
  const pads=new THREE.InstancedMesh(padPlate,padRubber,transforms.length);
  pads.name='Placas de turbo';
  transforms.forEach((matrix,i)=>pads.setMatrixAt(i,matrix));
  return pads;
}

/* ---------- lava que sube (modo "El piso es lava") ---------- */
// Las cavidades del basalto comparten mapa de normales y oclusión. Se crea
// al ver la primera balsa, sin consumir la semilla de la partida.
let raftPores;
function makeRaftPores() {
  const n=256, height=new Float32Array(n*n);
  for (let k=0;k<860;k++) {
    const cx=h1(k*4+1)*n, cy=h1(k*4+2)*n;
    const r=1.2+4.5*h1(k*4+3)**4, aspect=.62+.38*h1(k*4+4);
    for (let y=Math.floor(cy-r);y<=cy+r;y++) for (let x=Math.floor(cx-r);x<=cx+r;x++) {
      const d=Math.hypot(x-cx,(y-cy)/aspect)/r;
      const i=((y+n)%n)*n+(x+n)%n;
      height[i]=Math.min(height[i],smooth(.25,1,d)-1);
    }
  }
  const normal=normalFromH(n,height,1.28), pixels=new Uint8Array(n*n*4);
  for (let i=0;i<n*n;i++) {
    for (let c=0;c<3;c++) pixels[4*i+c]=normal[3*i+c]*255;
    pixels[4*i+3]=(1+height[i])*255;
  }
  const map=new THREE.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.generateMipmaps=true; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter; map.needsUpdate=true;
  return map;
}
export function raftMaterial() {
  if (!raftPores) raftPores=makeRaftPores();
  const mat=M.rock.clone();
  mat.normalScale.set(.85,.85);
  mat.emissive.setHex(0xff6a1a); mat.emissiveIntensity=.075;
  mat.customProgramCacheKey=()=>'eco-volcanic-raft';
  mat.onBeforeCompile=(shader)=>{
    shader.uniforms.tVesicles={value:raftPores};
    shader.uniforms.tCrust=weather;
    shader.fragmentShader='uniform sampler2D tVesicles, tCrust;\n'+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec4 cavities=texture2D(tVesicles,vMapUv*1.43);
        #ifdef USE_NORMALMAP_TANGENTSPACE
          normal=normalize(normal+tbn*vec3((cavities.xy-.5)*1.3,0.));
        #endif
      `)
      .replace('#include <emissivemap_fragment>',`
        vec4 crust=texture2D(tCrust,vMapUv*.41);
        vec4 splits=texture2D(tCrust,vMapUv*.194+.013*(crust.rb-.5));
        float seam=1.-smoothstep(.045,.175,splits.g);
        float melt=smoothstep(.38,.72,crust.r+.21*(splits.a-.5));
        float core=1.-smoothstep(.024,.108,splits.g);
        float ash=dot(diffuseColor.rgb,vec3(.3,.59,.11));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(ash),.64)
          *(.39+.61*cavities.a)*(.68+.46*splits.a)*(1.-.83*seam);
        totalEmissiveRadiance*=melt*(vec3(1.36,.38,.19)*seam+vec3(5.1,4.5,1.9)*core);
      `);
  };
  return mat;
}
const lavaBounce = new THREE.Color(1.85, 0.245, 0.027);
let lavaMesh = null;
export function setLava(on, y = 0) {
  if (!lavaMesh) {
    const m = new THREE.MeshStandardMaterial({ color: 0x1a0a04, roughness: 0.96, metalness: 0, emissive: 0xff5a10, emissiveIntensity: 1, envMapIntensity: 0.08 });
    const U = { uTime: shaderTime, tN: weather };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPl = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform sampler2D tN; varying vec3 vWPl;')
        .replace('#include <emissivemap_fragment>', `
vec2 flowUV = vWPl.xz * 0.024;
vec4 eddy = texture2D(tN, flowUV * 0.47 - vec2(uTime * 0.0018, 0.0));
vec4 crust = texture2D(tN, flowUV + 0.026 * (eddy.rb - 0.5) + vec2(0.002, -0.0012) * uTime);
vec4 veins = texture2D(tN, flowUV * 3.36 - 0.021 * crust.rb + vec2(-0.005, 0.002) * uTime);
float melt = smoothstep(0.42, 0.85, eddy.r + 0.19 * (crust.b - 0.5));
float seam = 1.0 - smoothstep(0.0, 0.19 + melt * 0.31, crust.g);
float capillary = (1.0 - smoothstep(0.0, 0.14, veins.g)) * (0.23 + 0.6 * crust.a);
float heat = clamp(0.15 + melt * 0.50 + seam * 0.8 + capillary * 0.44 + (veins.b - 0.5) * 0.19, 0.0, 1.0);
float core = heat * heat * heat;
diffuseColor.rgb = mix(vec3(0.013, 0.009, 0.009), vec3(0.058, 0.038, 0.027), crust.a * veins.r);
totalEmissiveRadiance = vec3(5.6, 0.36, 0.011) * core + vec3(4.2, 2.16, 0.18) * pow(core, 3.0);
`);
    };
    lavaMesh = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), m); lavaMesh.rotation.x = -Math.PI / 2; lavaMesh.renderOrder = 1; scene.add(lavaMesh);
  }
  lavaMesh.visible = on; lavaMesh.position.y = y;
  lavaLine.value = on ? y : -8000;
  // Rebote cálido del terreno incandescente en las caras orientadas al piso.
  hemi.groundColor.setHex(TOD[todName].hg);
  if (on) hemi.groundColor.lerp(lavaBounce, smooth(0, 10, y));
  if (waterMesh) waterMesh.visible = !on || y < 0;
}

/* ---------- ciudad (modo escondite) ---------- */
const roadStripe = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
function paintOnRoad(B, x, y, z, w, d, color) {
  const batch = B.roadmark ??= new Batch(M.roadmark,{cast:false});
  batch.add(roadStripe,mtx(x,y,z,0,0,0,w,1,d),color);
}
export function addRoadRect(B, x0, x1, z0, z1, y, col = 0x34373b) { const A = B.asphalt; (A || B.concrete).add(BOXG, mtx((x0 + x1) / 2, y - 0.25, (z0 + z1) / 2, 0, 0, 0, x1 - x0, 0.56, z1 - z0), A ? new THREE.Color(col).multiplyScalar(1.65).lerp(new THREE.Color(0x99968e), 0.78) : col, A ? 0.11 : 0.5); }
export function addLaneMarks(B, x0, x1, z0, z1, y, alongX) {
  const L = alongX ? x1 - x0 : z1 - z0, n = Math.floor(L / 6);
  // Las franjas de borde y juntas quedan fuera del cruce peatonal.
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  for (const side of [-1, 1]) {
    const shift = side * 5.38;
    const paint = h1(cx + cz + side) > 0.45 ? 0xd2a04e : 0xd7d2c0;
    paintOnRoad(B,cx + (alongX ? 0 : shift),y + .035,cz + (alongX ? shift : 0),
      alongX ? L + 3.2 : .11,alongX ? .11 : L + 3.2,paint);
    for (let i = -2; i <= 2; i++) {
      const offset = i * 5.2 + side * 1.72;
      B.paintFlat.add(BOXG, mtx(cx + (alongX ? offset : side * 5.83), y + 0.034,
        cz + (alongX ? side * 5.83 : offset), 0, alongX ? Math.PI / 2 : 0, 0, 0.34, 0.007, 0.034), 0x332f2e);
    }
  }
  for (let i = 0; i < n; i++) {
    const a = (alongX ? x0 : z0) + (i + .5) * L / n;
    paintOnRoad(B,alongX ? a : cx,y + .036,alongX ? cz : a,alongX ? 2.6 : .16,alongX ? .16 : 2.6,0xe8ddbb);
  }
}
export function addCrosswalk(B, cx, cz, y, alongX, w = 8) {
  for (let i = 0; i < 7; i++) {
    const offset = -w / 2 + .6 + i*(w-1.2)/6;
    const tint = new THREE.Color(0xe5e2d8).multiplyScalar(.89+.11*h1(cx+cz+i*61));
    paintOnRoad(B,cx+(alongX?0:offset),y+.036,cz+(alongX?offset:0),alongX?3:.55,alongX?.55:3,tint);
  }
}
/* local comercial: vidriera, cartel, góndolas y mostrador */
export function addShop(B, x, y, z, w, d, door, tone, kind = 0) {
  const ry = Math.atan2(door.nx, door.nz), W = door.nx ? d : w, D = door.nx ? w : d;
  const K = new Kit(B, x, y, z, ry), t = 0.25, F = 0.2, CH = F + 4.0, ix0 = -W / 2 + t, ix1 = W / 2 - t, iz0 = -D / 2 + t, iz1 = D / 2 - t;
  const ext = { b: B.plaster, c: tone, u: 0.5 }, int = { b: B.plaster, c: 0xd8d4cc, u: 0.5 };
  K.bx(B.concrete, -W / 2 - 0.05, W / 2 + 0.05, -2.5, F, -D / 2 - 0.05, D / 2 + 0.05, 0x8d8a84, 0.5, 'floor');
  K.bx(B.tiles, ix0, ix1, F - 0.01, F + 0.006, iz0, iz1, pick([0xe4e0d8, 0xd8d0c4, 0xc8c8c8]), 0.58);
  const big = (a0, a1) => ({ a0, a1, y0: F + 0.5, y1: F + 3.2, t: 'win' });
  K.wall('x', D / 2 - t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: 1 }, [big(-W / 2 + 0.6, -1.0), { a0: -0.8, a1: 0.8, y0: F, y1: F + 2.6, t: 'door', leaf: 0x2a2d31, double:true, glazed:true }, big(1.0, W / 2 - 0.6)], { trim: 0x2a2d31 });
  K.wall('x', -D / 2 + t / 2, -W / 2, W / 2, -0.4, CH, t, { ext, int, side: -1 }, [{ a0: -0.5, a1: 0.5, y0: F, y1: F + 2.3, t: 'door', leaf: 0x6b4a32 }], { trim: 0xf0ede6 });
  for (const sd of [-1, 1]) K.wall('z', sd * (W / 2 - t / 2), -D / 2 + t, D / 2 - t, -0.4, CH, t, { ext, int, side: sd }, [], { trim: 0xf0ede6 });
  K.bx(B.plaster, -W / 2, W / 2, CH, CH + 0.9, -D / 2, D / 2, tone, 0.5, 'ceil');
  K.bx(B.concrete, -W / 2 - 0.1, W / 2 + 0.1, CH + 0.9, CH + 1.05, -D / 2 - 0.1, D / 2 + 0.1, 0xd9d5cc, 0.5);
  K.bx(B.plaster, ix0, ix1, CH - 0.04, CH, iz0, iz1, 0xc8c4bc, 0.5);
  // Toldo inclinado, faldón y ménsulas sobre la vidriera.
  const aw = pick([0x963b2c, 0x355667, 0x295e4c, 0xb5823e, 0x724258, 0x386d66]);
  const stripes = 2 * Math.round(W / 1.42);
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 ? 0xe9ddc4 : aw, dx = W / stripes, a = -W / 2 + dx * i;
    K.g(B.paintFlat, BOXG, a + dx / 2, F + 3.29, D / 2 + 0.79, dx + 0.004, 0.083, 1.69, color, 0, 0.36);
    K.bx(B.paintFlat, a, a + dx, F + 2.71, F + 3.03, D / 2 + 1.54, D / 2 + 1.6, color);
  }
  for (const a of [-W / 2 + 0.11, -0.92, 0.92, W / 2 - 0.11]) {
    K.g(B.paintFlat, BOXG, a, F + 2.83, D / 2 + 0.71, 0.06, 0.06, 1.58, 0x283233, 0, -0.18);
    K.bx(B.hbrick, a - 0.12, a + 0.12, F, F + 3.53, D / 2, D / 2 + 0.16, 0xe1cbbb, 0.78);
  }
  K.bx(B.wood, -W * 0.49, W * 0.49, F + 3.55, F + 4.65, D / 2, D / 2 + 0.13, 0x776654, 0.41);
  K.bx(B.paintFlat, -W * 0.35, W * 0.35, F + 3.71, F + 4.50, D / 2 + 0.13, D / 2 + 0.24, aw);
  const print=commercialPrint(B), steel=0x263735, cream=0xeee7d7;
  print.sign(K,8,0,F+4.105,D/2+.249,W*.69,.775);
  // Señalización de los sectores y luminarias lineales en el cielorraso.
  for (const s of [-1,1]) {
    const sx=s*W*.262;
    K.bx(B.paintFlat,sx-1.69,sx+1.69,F+2.31,F+3.04,iz0,iz0+.085,steel);
    print.sign(K,s===1?9:11,sx,F+2.675,iz0+.091,3.28,.677);
    K.bx(B.paintFlat,sx-2.64,sx+2.64,F+.02,F+.86,iz0,iz0+.026,aw);
    K.bx(B.paintFlat,sx-2.64,sx+2.64,F+.86,F+.915,iz0,iz0+.035,cream);
    const a=s<0?-W/2+.65:1.05,b=s>0?W/2-.65:-1.05;
    for(const h of [1.04,1.115]) K.bx(B.paintFlat,a,b,F+h,F+h+.026,D/2-.102,D/2-.1,cream);
    for (const yy of [.48,3.16]) K.bx(B.paintFlat,a-.048,b+.048,F+yy,F+yy+.054,iz1-.026,D/2+.024,steel);
    for (const dx of [.25,.75]) {
      const px=a+dx*(b-a);
      K.bx(B.paintFlat,px-.017,px+.017,F+.5,F+3.16,iz1+.064,D/2-.08,steel);
    }
  }
  print.sign(K,15,-W*.338,F+1.69,D/2-.09,.79,.94);
  for(const pos of [-W*.285,0,W*.285]) for(const dz of [-D*.22,D*.22]) {
    K.bx(B.paintFlat,pos-.142,pos+.142,CH-.157,CH-.046,dz-1.49,dz+1.49,steel);
    K.bx(B.glow,pos-.104,pos+.104,CH-.179,CH-.153,dz-1.441,dz+1.441,0xfff2d8);
  }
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
      K.bx(B.paintFlat,-.404,.404,.012,.15,-L/2,L/2,steel);
      for(const end of [-1,1]) {
        const p=end*L/2;
        K.bx(B.paintFlat,-.444,.444,.07,1.69,p-.019,p+.019,aw);
        K.bx(B.paintFlat,-.408,.408,.13,1.625,p-.025,p+.025,cream);
        if(end===1) print.sign(K,15,0,1.061,p+.028,.673,.861);
      }
      for(let k=0;k<4;k++) {
        const yy=.15+k*.42;
        K.bx(B.paintFlat,-.45,.45,yy,yy+.03,-L/2,L/2,0xc2bbaa);
        for(const sx of [-1,1]) K.bx(B.paintFlat,sx*.45-.006,sx*.45+.006,yy-.017,yy+.024,-L/2,L/2,steel);
        for(let q=0;q<Math.floor(L/.3);q++) for(const sx of [-1,1]) {
          // Mantenemos los dos sorteos originales por envase para no
          // desplazar el resto de la ciudad en una partida con semilla.
          const height=.248+rng()*.081, width=.19+rng()*.053;
          const z0=-L/2+q*.3+.143, index=(Math.floor(q/3)+k*3+i*2+(sx>0?1:0))%8;
          print.item(K,index,sx*.295,yy+.03+height/2,z0,.225,height,width);
          if(q%3===1) K.bx(B.paintFlat,sx*.455-.003,sx*.455+.003,yy-.014,yy+.02,z0-.073,z0+.073,0xf1d6a0);
        }
      }
    });
  }
  K.at(ix1-1.4,F,iz1-1.6,3,()=>{
    K.bx(null,-1.1,1.1,0,1.05,-.45,.45,0,0,'furn');
    K.bx(B.wood,-1.1,1.1,0,1,-.45,.45,0x745132,.6);
    K.bx(B.concrete,-1.15,1.15,1,1.05,-.5,.5,0xded7c8,.5);
    K.bx(B.paintFlat,-1.107,1.107,.016,.134,.449,.463,steel);
    for(let i=-7;i<=7;i++) K.bx(B.wood,i*.143-.016,i*.143+.016,.132,1,.448,.471,0xa87545,.62);
    K.bx(B.paintFlat,-.57,.57,.393,.77,.473,.502,steel);
    print.sign(K,10,0,.58,.505,1.09,.34);
    // Terminal con impresora de recibos, pantalla orientada y lector.
    K.bx(B.plastic,-.287,.287,1.05,1.143,-.213,.156,steel);
    K.bx(B.paintFlat,-.037,.037,1.143,1.397,-.076,.034,steel);
    K.g(B.plastic,new RoundedBoxGeometry(.518,.321,.053,1,.021),0,1.425,0,1,1,1,steel,0,-.152);
    K.g(B.glass,BOXG,0,1.431,.03,.481,.271,.008,0xffffff,0,-.152);
    K.g(B.glow,BOXG,0,1.374,.041,.284,.009,.004,0x74bca7,0,-.152);
    K.bx(B.plastic,.452,.661,1.051,1.239,-.137,.085,0x444946);
    K.bx(B.paintFlat,.486,.623,1.239,1.321,-.051,-.041,cream);
    K.g(B.plastic,BOXG,-.421,1.137,.289,.154,.063,.226,steel,0,.352);
    K.g(B.glass,BOXG,-.421,1.158,.25,.122,.025,.105,0xffffff,0,.352);
    for(let j=0;j<3;j++)print.item(K,2+j,-.884+j*.184,1.17,-.053,.153,.24,.174);
    for(const side of [-1,1]) K.bx(B.chrome,side*.398-.006,side*.398+.006,2.91,3.94,-.019,.019);
    K.bx(B.paintFlat,-.623,.623,2.48,2.937,-.043,.043,steel);
    print.sign(K,10,0,2.706,.047,1.194,.409);
  });
  K.at(ix0 + 0.4, F, iz0 + 0.5, 0, () => FURN.fridge(K)); K.at(ix0 + 1.2, F, iz0 + 0.5, 0, () => FURN.fridge(K));
  return { solids: K.solids, regions: K.regions, spots: K.spots(R, 3, 0, 0.45), foot: K.wb(-W / 2, W / 2, 0, 1, -D / 2, D / 2 + 1.4) };
}
/* depósito: nave grande con pilas de cajones (ideal para esconderse) */
// Un atlas local para envases, carteles y etiquetas de expedición.
// Reutiliza UV en la geometría de las cajas para no sumar seis caras.
function commercialPrint(B) {
  if (!M.commercialPrint) {
    const canvas=document.createElement('canvas'), S=320;
    canvas.width=canvas.height=S*4;
    const ctx=canvas.getContext('2d'), cream='#f4e8ce', navy='#183536';
    const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
    const disc=(x,y,r,c)=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
    const text=(word,x,y,size,color=cream,weight=700)=>{
      ctx.fillStyle=color;ctx.font=weight+' '+size+'px sans-serif';ctx.textAlign='center';ctx.fillText(word,x,y,296);
    };
    const products=['AVENA','ARROZ','CAFÉ','YERBA','LECHE','CACAO','TÉ','TRIGO'];
    const tones=['#a15a26','#aa3832','#573226','#386c53','#32648a','#78402f','#48664b','#ac7434'];
    for(let i=0;i<16;i++){
      ctx.save(); ctx.translate((i%4)*S,Math.floor(i/4)*S);
      if(i<8) {
        rect(0,0,S,S,tones[i]); rect(0,17,S,4,cream);rect(0,294,S,4,cream);
        text('LA COSTA',160,57,25);
        rect(0,77,S,67,cream);text(products[i],160,131,54,tones[i],900);
        disc(160,213,55,cream);disc(160,213,48,tones[i]);
        for(let k=0;k<5;k++) {
          ctx.save();ctx.translate(160,249);ctx.rotate((k-2)*.36);
          ctx.fillStyle=cream;ctx.beginPath();ctx.ellipse(0,-36,6,30,0,0,2*Math.PI);ctx.fill();ctx.restore();
        }
        text('500 g',260,276,20);
      } else if(i<12){
        rect(0,0,S,S,i===8?navy:i===9?'#763b28':i===10?'#23545e':'#5a6044');
        rect(0,20,S,5,cream);rect(0,295,S,5,cream);
        ctx.save();ctx.scale(1,3.5);
        text(['MERCADO LA COSTA','ALMACÉN','CAJA','BEBIDAS'][i-8],160,61,i===8?35:41);ctx.restore();
      } else if(i===12) {
        rect(0,0,S,S,'#ded6bf');rect(12,12,S-24,S-24,'#2c3131');rect(17,17,S-34,S-34,'#f5efdf');
        text('PUERTO SUR',160,62,31,navy);text('L-24',151,153,92,navy,900);
        for(let k=0;k<58;k++)rect(39+k*4.2,178,1+(k*11%3),78,navy);
        text('0816   7320   4916',160,287,23,navy);
      } else if(i===13) {
        rect(0,0,S,S,'#d6a340');rect(12,12,S-24,S-24,navy);rect(18,18,S-36,S-36,'#e2b24f');
        for(const x of [104,216]){
          ctx.beginPath();ctx.moveTo(x,42);ctx.lineTo(x+46,107);ctx.lineTo(x-46,107);ctx.fillStyle=navy;ctx.fill();
          rect(x-15,99,30,96,navy);
        }
        rect(64,202,192,12,navy);text('FRÁGIL',160,276,49,navy);
      } else if(i===14){
        rect(0,0,S,S,navy);rect(0,24,S,9,'#cf9839');rect(0,284,S,9,'#cf9839');
        ctx.save();ctx.scale(1,2.15);text('DESPACHO',160,83,52);text('PUERTO SUR',160,114,20);ctx.restore();
      } else {
        rect(0,0,S,S,'#fbf4d9');rect(0,0,S,94,'#a54029');text('OFERTA',160,71,62);
        text('2×1',160,230,161,navy,900);text('LA COSTA',160,287,29,navy);
      }
      ctx.restore();
    }
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=ANISO;
    M.commercialPrint=new THREE.MeshStandardMaterial({map,roughness:.71,emissiveMap:map,emissive:0x34312a});
  }
  const batch=B.commercialPrint ??= new Batch(M.commercialPrint,{cast:false,chunk:64,far:86});
  const texture=(geo,index)=>{
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,(index%4+.015+uv.getX(i)*.97)/4,(3-Math.floor(index/4)+.015+uv.getY(i)*.97)/4);
    return geo;
  };
  const boxes=Array.from({length:8},(_,i)=>texture(new THREE.BoxGeometry(),i));
  const signs=Array.from({length:8},(_,i)=>texture(new THREE.PlaneGeometry(),i+8));
  return {
    item:(K,index,x,y,z,w,h,d)=>K.g(batch,boxes[index],x,y,z,w,h,d),
    sign:(K,index,x,y,z,w,h,rot=0)=>K.g(batch,signs[index-8],x,y,z,w,h,1,0xffffff,0,0,rot)
  };
}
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
  const print=commercialPrint(B), frame=0x273e4a, safety=0xca822f;
  // Cerchas, difusores y guías de piso. No agregan luces por edificio.
  for (let i=-2;i<=2;i++) {
    const line=i*D*.19;
    for(const y0 of [CH-.88,CH-.16])
      K.bx(B.paintFlat,-ix1,ix1,y0,y0+.113,line-.082,line+.082,frame);
    const dx=ix1/8;
    for(let k=-8;k<8;k++){
      K.g(B.paintFlat,BOXG,dx*(k+.5),CH-.466,line,Math.hypot(dx,.732),.074,.084,frame,0,0,0,Math.atan2(.732,dx)*(k%2?1:-1));
    }
    for(const s of [-1,1]) {
      const px=s*ix1*.435;
      K.bx(B.paintFlat,px-1.39,px+1.39,CH-1.048,CH-.884,line-.196,line+.196,0x4a5055);
      K.bx(B.glow,px-1.275,px+1.275,CH-1.061,CH-1.049,line-.131,line+.131,0xe0e8dd);
    }
  }
  for(const side of [-1,1]) {
    K.bx(B.paintFlat,side*2.62-.057,side*2.62+.057,F+.005,F+.009,iz0+.58,iz1-.06,0xc99835);
    K.bx(B.paintFlat,side*2.81-.019,side*2.81+.019,F+.005,F+.009,iz0+.58,iz1-.06,0xe5ce89);
    const dx=side*ix1;
    for(let k=-2;k<=2;k++){
      const p=k*D*.215;
      K.bx(B.paintFlat,dx-.126,dx+.126,F,CH-.074,p-.124,p+.124,frame);
      K.bx(B.paintFlat,dx-.143,dx+.143,F,F+1.393,p-.137,p+.137,safety);
      for(let j=0;j<3;j++) K.bx(B.paintFlat,dx-.15,dx+.15,F+.295+j*.34,F+.421+j*.34,p-.145,p+.145,0x24292a);
    }
    K.bx(B.paintFlat,dx-.046,dx+.046,F,F+1.096,iz0,iz1,0x3b505a);
    K.bx(B.paintFlat,dx-.05,dx+.05,F+1.112,F+1.245,iz0,iz1,safety);
  }
  for(const [lo,hi] of [[ix0,-.63],[.63,ix1]]) {
    K.bx(B.paintFlat,lo,hi,F+.016,F+1.096,iz0,iz0+.034,0x3b505a);
    K.bx(B.paintFlat,lo,hi,F+1.112,F+1.245,iz0,iz0+.036,safety);
  }
  K.bx(B.paintFlat,-3.61,3.61,F+3.67,F+5.63,iz0+.04,iz0+.117,frame);
  print.sign(K,14,0,F+4.65,iz0+.125,7.05,1.834);
  for(const zz of [-5.3,1.8,8.36]) {
    K.bx(B.paintFlat,-.132,.132,F+.006,F+.012,zz-.56,zz+.61,0xe3ce8b);
    for(const s of [-1,1]) K.g(B.paintFlat,BOXG,s*.259,F+.01,zz-.33,.172,.007,.87,0xe3ce8b,0,0,s*.77);
  }
  const crate=(cx,cz,lv,s2=1.2)=>K.at(cx,F+lv*s2,cz,0,()=>{
    const h=s2/2, wood=pick([0xb08a5a,0xa07a4a,0xc09a6a]);
    K.bx(null,-h,h,0,s2,-h,h,0,0,'furn');
    K.bx(B.wood,-h+.035,h-.035,.115,s2-.024,-h+.035,h-.035,wood,.65);
    K.bx(B.wood,-h,h,.069,.143,-h,h,0xba9459,.6);
    for(const side of [-1,1]){
      K.bx(B.wood,side*(h-.104)-.071,side*(h-.104)+.071,0,.092,-h,h,0x8b603e,.54);
      K.at(0,0,0,side===1?0:2,()=>{
        for(const band of [.22,s2-.093])
          K.bx(B.wood,-h,h,band-.055,band+.055,h-.041,h,0xc39b64,.66);
        for(const x0 of [-h+.068,h-.068])
          K.bx(B.wood,x0-.05,x0+.05,.267,s2-.14,h-.04,h,0xc7a272,.66);
        K.g(B.wood,BOXG,0,s2*.544,h-.025,1.19,.088,.044,0xb89667,.62,0,0,.692);
        print.sign(K,12,-.229,.827,h+.003,.292,.269);
        print.sign(K,13,.248,.431,h+.003,.185,.189);
        for(const z0 of [-.374,.374]) K.bx(B.paintFlat,h-.04,h-.028,.148,s2-.012,z0-.019,z0+.019,frame);
      });
    }
  });
  for (let gx = ix0 + 2; gx < ix1 - 2; gx += 4.5) for (let gz = iz0 + 2; gz < iz1 - 5; gz += 4.2) {
    if (Math.abs(gx) < 3.6 && gz > iz1 - 9) continue;
    if (rng() < 0.3) continue;
    const n = 1 + Math.floor(rng() * 3);
    for (let lv = 0; lv < n; lv++) crate(gx + (rng() - 0.5) * 0.6, gz + (rng() - 0.5) * 0.6, lv);
    if (rng() < 0.6) crate(gx + 1.25, gz, 0);
  }
  for (const sx of [-1,1]) K.at(sx*(ix1-.6),F,0,sx>0?3:1,()=>{
    const span=D*.3, step=span*2/6;
    K.bx(null,-span,span,0,3.6,-.5,.5,0,0,'furn');
    for(let k=0;k<4;k++) {
      const yy=k*1.15;
      K.bx(B.paintFlat,-span,span,yy,yy+.06,-.5,.5,0x57636a);
      K.bx(B.paintFlat,-span,span,yy-.007,yy+.115,.44,.51,safety);
      if(k===3) continue;
      for(let bay=0;bay<6;bay++){
        const center=-span+step*(bay+.5);
        K.bx(B.paintFlat,center-.12,center+.12,yy+.015,yy+.089,.51,.517,0xe5dcd0);
        if((bay*3+sx+k)%5===0) continue;
        for(const off of [-1,1]) {
          const dx=center+off*step*.188, w0=step*.172;
          const top=yy+.58+((bay+k+off+3)%3)*.143;
          K.bx(B.paintFlat,dx-w0,dx+w0,yy+.067,top,-.407,.403,(bay+k+off)%2?0xae8156:0x9c7149);
          K.bx(B.paintFlat,dx-.049,dx+.049,yy+.069,top+.004,-.409,.407,0xc49a65);
          print.sign(K,(bay+off+k)%3===0?13:12,dx-.123,top-.182,.411,.214,.186);
        }
      }
    }
    for(let k=0;k<=6;k++){
      const px=-span+k*step;
      for(const side of [-1,1]) K.bx(B.paintFlat,px-.047,px+.047,0,3.615,side*.465-.048,side*.465+.048,frame);
      K.bx(B.paintFlat,px-.076,px+.076,0,.328,.401,.534,safety);
    }
  });
  return { solids: K.solids, regions: K.regions, spots: K.spots(R, 8, 0, 0.35), foot: K.wb(-W / 2, W / 2, 0, 1, -D / 2, D / 2) };
}
/* edificio de departamentos (macizo, con terraza transitable) */
export function addTower(B, x, y, z, w, d, h, tone) {
  /* edificio de la ciudad: planta baja con hall abierto (se puede entrar) y el resto cerrado */
  const K = new Kit(B, x, y, z, 0), t = 0.3, F = 0.15, LH = F + 4.2, ix0 = -w / 2 + t, ix1 = w / 2 - t, iz0 = -d / 2 + t, iz1 = d / 2 - t;
  const ext = { b: B.plaster, c: tone, u: 0.5 }, int = { b: B.plaster, c: 0xe8e3da, u: 0.5 };
  K.bx(B.concrete, -w / 2 - 0.15, w / 2 + 0.15, -1, F, -d / 2 - 0.15, d / 2 + 0.15, 0x8d8a84, 0.5, 'floor');
  K.bx(B.tiles, ix0, ix1, F - 0.01, F + 0.006, iz0, iz1, pick([0xe0dcd2, 0xcfc8bb, 0xd8d8d4]), 0.57);
  const trim = 0x79756a;
  for (const side of [-1, 1]) {
    const edge = side > 0 ? ix1 - 0.06 : ix0 + 0.06;
    K.g(B.concrete, BOXG, edge, F + .085, 0, .12, .17, iz1 - iz0, trim, .55);
    K.g(B.plaster, BOXG, edge, LH - .22, 0, .28, .44, iz1 - iz0, 0xbcb9aa, .5);
    for (let pos = iz0 + 1.85; pos < iz1 - 1; pos += 3.3) {
      K.g(B.paintFlat, BOXG, side * w * .21, LH - .061, pos, .28, .071, 1.68, 0x777a71);
      K.g(B.plastic, BOXG, side * w * .21, LH - .102, pos, .238, .021, 1.58, 0xe7e0ca);
    }
  }
  K.g(B.paintFlat, BOXG, 0, F + .013, iz1 - 0.94, 1.96, .013, 1.35, 0x414340);
  for (let i = 0; i < 16; i++) K.g(B.concrete, BOXG, 0, F + .023, iz1 - 1.53 + i * .077, 1.9, .008, .051, 0x55564e, .5);
  const win = (a0, a1) => ({ a0, a1, y0: F + 0.45, y1: F + 3.4, t: 'win' });
  K.wall('x', d / 2 - t / 2, -w / 2, w / 2, -0.4, LH, t, { ext, int, side: 1 }, [win(-w / 2 + 0.7, -1.5), { a0: -1.2, a1: 1.2, y0: F, y1: F + 2.8, t: 'door', leaf: 0x2a2d31, double:true, glazed:true }, win(1.5, w / 2 - 0.7)], { trim: 0x2a2d31 });
  K.wall('x', -d / 2 + t / 2, -w / 2, w / 2, -0.4, LH, t, { ext, int, side: -1 }, [{ a0: w / 2 - 2.2, a1: w / 2 - 1.2, y0: F, y1: F + 2.3, t: 'door', leaf: 0x6b4a32 }], { trim: 0xf0ede6 });
  for (const sd of [-1, 1]) K.wall('z', sd * (w / 2 - t / 2), -d / 2 + t, d / 2 - t, -0.4, LH, t, { ext, int, side: sd }, [win(-d / 2 + 2, -1), win(1, d / 2 - 2)], { trim: 0xf0ede6 });
  K.bx(B.plaster, -w / 2, w / 2, LH, h, -d / 2, d / 2, tone, 0.5, 'wall');
  K.bx(B.interiorPlaster || B.plaster, ix0, ix1, LH - 0.05, LH, iz0, iz1, 0xf2efe8, 0.5);
  K.bx(B.concrete, -w / 2 - 0.15, w / 2 + 0.15, LH, LH + 0.35, -d / 2 - 0.15, d / 2 + 0.15, 0x8d8a84, 0.5);
  K.bx(B.concrete, -w / 2 - 0.2, w / 2 + 0.2, h, h + 0.3, -d / 2 - 0.2, d / 2 + 0.2, 0xd9d5cc, 0.5, 'ceil');
  for (const [x0, x1, z0, z1] of [[-w / 2, w / 2, d / 2 - 0.2, d / 2], [-w / 2, w / 2, -d / 2, -d / 2 + 0.2], [w / 2 - 0.2, w / 2, -d / 2, d / 2], [-w / 2, -w / 2 + 0.2, -d / 2, d / 2]]) K.bx(B.plaster, x0, x1, h + 0.3, h + 1.2, z0, z1, tone, 0.5);
  const floors = Math.max(0, Math.floor((h - LH - 1.6) / 3.1));
  const accent = h1(x + 7 * z), tr = accent > 0.61 ? 0x373f43 : accent > 0.32 ? 0x675b4c : 0xb5afa2;
  // Losas en relieve y paños verticales de ladrillo en las esquinas.
  for (let f = 1; f < floors; f += 2) {
    const level = LH + f * 3.1 - 0.18;
    K.bx(B.concrete, -w / 2 - 0.19, w / 2 + 0.19, level, level + 0.19, -d / 2 - 0.19, d / 2 + 0.19, 0xaca49a, 0.38);
  }
  if (accent > 0.38) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * (w / 2 - 0.21), cz = sz * (d / 2 - 0.21);
    K.bx(B.hbrick, cx - 0.32, cx + 0.32, LH + 0.35, h, cz - 0.32, cz + 0.32, 0xd8c5b5, 0.83);
  }
  for (const [ax, c, side, L] of [['x', d / 2, 1, w], ['x', -d / 2, -1, w], ['z', -w / 2, -1, d], ['z', w / 2, 1, d]]) {
    const n = Math.max(1, Math.floor(L / 3.2));
    const bay = Math.min(n - 1, Math.floor(accent * n)), screen = accent > 0.5 ? 0x405359 : 0x954d32;
    for (let f = 0; f < floors; f++) {
      for (let i = 0; i < n; i++) {
        const a = -L / 2 + (i + 0.5) * L / n;
        K.fakeWin(ax, c, side, a, LH + 1.3 + f * 3.1, 1.52 + 0.47 * accent, 1.78, tr, null);
      }
      // Balcones desplazados en plantas alternas, siempre sobre los accesos.
      if (f % 2 && accent < 0.48) continue;
      const corner = f % 3 ? bay : n - bay - 1;
      const a = -L / 2 + (corner + 0.5) * L / n;
      const floor = LH + f * 3.1;
      K.at(ax === 'x' ? a : c, floor, ax === 'x' ? c : a, ax === 'x' ? side > 0 ? 0 : 2 : side, () => {
        K.bx(B.concrete, -1.48, 1.48, -0.09, 0.09, 0, 1.19, 0xcec4b4, 0.38);
        K.bx(B.paintFlat, -1.47, 1.47, 1.08, 1.15, 1.09, 1.18, 0x293330);
        K.bx(B.paintFlat, -1.45, 1.45, 0.12, 0.77, 1.12, 1.17, screen);
        for (const sx of [-1.4, 0, 1.4])
          K.bx(B.paintFlat, sx - 0.036, sx + 0.036, 0.06, 1.11, 1.06, 1.12, 0x273334);
        for (const sx of [-1.4, 1.4])
          K.bx(B.paintFlat, sx - 0.036, sx + 0.036, 1.08, 1.15, 0, 1.13, 0x273334);
        const garden = h1(x+z*2+f*41+c*side);
        if (garden > .63 && f < 5) {
          const center = garden > .83 ? -.67 : .67;
          K.g(B.paintFlat,BOXG,center,.95,1.21,1.12,.205,.24,0x985b40);
          K.g(B.paintFlat,BOXG,center,1.043,1.21,1.17,.05,.27,0xb17151);
          flowerBox(K,center,1.068,1.235,1.07,garden>.79 ? 0xf3e4b7 : 0xdb4535);
        }
      });
    }
  }
  // Zócalo de acceso y marquesina con remate, tirantes y luminarias.
  const face = d / 2;
  for (const side of [-1, 1]) {
    const cx = side * (w / 2 - 0.31);
    K.bx(B.concrete, cx - 0.21, cx + 0.21, F, LH, face - 0.07, face + 0.09, 0xaca79b, 0.51);
    for (let f = 0; f < 5; f++) {
      const h = F + 0.25 + f * 0.74;
      K.bx(B.paintFlat, cx - 0.194, cx + 0.194, h, h + 0.018, face + 0.09, face + 0.096, 0x706c66);
    }
  }
  K.bx(B.paintFlat, -2.2, 2.2, F + 3.0, F + 3.15, face, face + 1.3, 0x34413e);
  K.bx(B.paintFlat, -2.24, 2.24, F + 2.96, F + 3.17, face + 1.22, face + 1.31, 0x575854);
  for (const side of [-1, 1]) {
    K.g(B.chrome, CYL, side * 1.83, F + 3.58, face + .61, .019, 1.44, .019, undefined, 0, -.83);
    K.g(B.paintFlat, CYL, side * 1.06, F + 2.977, face + .67, .085, .037, .085, 0x333733);
    K.g(B.plastic, CYL, side * 1.06, F + 2.953, face + .67, .074, .014, .074, 0xe5dec6);
  }
  /* hall: recepción, ascensores, sillones y plantas */
  const R = K.room(ix0, ix1, iz0, iz1, F, [K.w(0, F, d / 2 + 2.2), K.w(0, F, iz1 - 1.2)], 'edificio'); R.lane = false;
  const brass = 0xab8957, slate = 0x293b39, oak = 0xa07550;
  K.at(0, F, iz0 + 2.4, 0, () => {
    K.bx(null, -1.7, 1.7, 0, 1.1, -0.45, 0.45, 0, 0, 'furn');
    K.bx(B.wood,-1.7,1.7,0,1.05,-.45,.413,0x614735,.6);
    K.bx(B.concrete,-1.75,1.75,1.05,1.1,-.5,.5,0xe8e4dc,.5);
    // Listones verticales y cantos de latón del mostrador.
    for (let i=-16;i<=16;i++) K.g(B.wood,BOXG,i*.102,.565,.43,.076,.89,.04,oak,.39);
    for (const h of [.11,1.014]) K.g(B.carPaint,BOXG,0,h,.438,3.4,.035,.04,brass);
    K.g(B.paintFlat,BOXG,-.7,1.113,-.08,.32,.026,.235,slate);
    K.g(B.paintFlat,BOXG,-.7,1.24,-.08,.065,.25,.056,slate);
    K.g(B.paintFlat,BOXG,-.7,1.416,-.09,.58,.349,.054,slate,0,.12);
    K.g(B.glass,BOXG,-.7,1.422,-.118,.553,.315,.015,0xffffff,0,.12);
    K.g(B.wood,BOXG,0,2.063,-2.362,2.73,4.115,.076,oak,.4);
    K.g(B.paintFlat,BOXG,0,2.159,-2.3,2.21,1.313,.061,slate);
    K.g(B.carPaint,BOXG,0,2.159,-2.26,2.16,1.26,.03,brass);
    K.g(B.art,artGeo(Math.floor(accent*8),2.08,1.18),0,2.159,-2.238);
  });
  for (const sd of [-1,1]) {
    // Guarda de piedra en el piso, con dos líneas a lo largo del hall.
    K.g(B.tiles,BOXG,sd*1.41,F+.009,0,.263,.006,iz1-iz0,slate,.57);
    K.g(B.carPaint,BOXG,sd*1.41,F+.014,0,.018,.004,iz1-iz0,brass);
    // La salida trasera ocupa el extremo derecho en las torres angostas.
    if (sd > 0 && w/4 + .88 > w/2 - 2.28) continue;
    K.at(sd*w/4,F,iz0,0,() => {
      K.g(B.paintFlat,BOXG,0,1.318,.03,1.747,2.636,.07,slate);
      K.g(B.paintFlat,BOXG,0,2.789,.03,.46,.18,.072,slate);
      K.g(B.glow,BOXG,0,2.789,.071,.16,.027,.012,0xffd694);
      for(const side of [-1,1]) {
        K.g(B.carPaint,BOXG,side*.377,1.25,.064,.736,2.5,.054,0x959993);
        K.g(B.carPaint,BOXG,side*.803,1.25,.078,.086,2.5,.091,brass);
      }
    });
  }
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
  y += 0.032;
  B.asphalt.add(BOXG, mtx(x, y - 0.017, z, 0, 0.1 + 0.09 * h1(x + z), 0, 1.52, 0.013, 1.85), 0x34312e, 0.21);
  B.chrome.add(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 24), mtx(x, y, z), 0x3c3b38);
  B.paintFlat.add(new THREE.TorusGeometry(0.4, 0.025, 4, 24), mtx(x, y + 0.016, z, Math.PI / 2), 0x2a2a28);
  for (let i = -2; i <= 2; i++) B.paintFlat.add(BOXG, mtx(x + i * 0.13, y + 0.017, z, 0, 0, 0, 0.04, 0.008, 0.6 - Math.abs(i) * 0.1), 0x2e2d2a);
}
export function addDrain(B, x, y, z, ry) {
  y += 0.019;
  B.chrome.add(BOXG, mtx(x, y, z, 0, ry, 0, 0.95, 0.03, 0.38), 0x2e2f30);
  for (let i = -3; i <= 3; i++) B.paintFlat.add(BOXG, mtx(x + Math.cos(ry) * i * 0.12, y + 0.016, z - Math.sin(ry) * i * 0.12, 0, ry, 0, 0.05, 0.006, 0.3), 0x121314);
}
export function addBench(B, x, y, z, ry) {
  touchPush('banco', x, y, z, ry, { fn: 'bench', a: [] });
  const K = new Kit(B, x, y, z, ry);
  const wood = 0x9b795b, iron = 0x353939;
  for (let slat = 0; slat < 5; slat++) {
    const depth = -0.21 + slat * 0.086;
    K.bx(B.wood, -0.91, 0.91, 0.405, 0.444, depth, depth + 0.075, wood);
  }
  for (let slat = 0; slat < 4; slat++) {
    const h = 0.534 + slat * 0.079;
    K.g(B.wood, BOXG, 0, h, -0.19 - slat * 0.016, 1.82, 0.068, 0.034, wood, 0.6, -0.18);
  }
  for (const leg of [-0.72, 0.72]) {
    K.bx(B.paintFlat, leg - 0.032, leg + 0.032, 0.02, 0.413, 0.134, 0.203, iron);
    K.g(B.paintFlat, BOXG, leg, 0.415, -0.196, 0.064, 0.82, 0.061, iron, 0, -0.16);
    K.bx(B.paintFlat, leg - 0.047, leg + 0.047, 0.24, 0.278, -0.23, 0.214, iron);
    K.bx(B.paintFlat, leg - 0.06, leg + 0.06, 0, 0.024, 0.097, 0.234, iron);
  }
}
export function addDumpster(B, x, y, z, ry) {
  touchPush('contenedor', x, y, z, ry, { fn: 'dumpster', a: [] });
  const base = mtx(x, y, z, 0, ry);
  const ranges = [];
  const part = (batch, geo, color, ...transform) => ranges.push(batch.add(geo, mtx(...transform).premultiply(base), color));
  const paint = pick([0x335747, 0x3d5260, 0x545755]);
  part(B.carPaint, new RoundedBoxGeometry(1.86, 0.98, 1.05, 1, 0.046), paint, 0, 0.68, 0);
  part(B.carPaint, BOXG, paint, 0, 1.12, 0.006, 0, 0, 0, 1.89, 0.095, 1.09);
  for (const side of [-1, 1]) {
    part(B.rubber, new RoundedBoxGeometry(0.918, .091, 1.065, 1, .026), 0x55575a, side * .472, 1.205, 0, 0.07);
    part(B.paintFlat, BOXG, 0x292b2b, side * .48, 1.268, .38, 0.07, 0, 0, .21, .024, .054);
    for (const z2 of [-.39, .39]) {
      part(B.chrome, BOXG, 0xc0c2c1, side * .73, .183, z2, 0, 0, 0, .058, .15, .038);
      part(B.rubber, CYL, 0x141414, side * .73, .091, z2, 0, 0, Math.PI / 2, .092, .066, .092);
    }
    for (const rail of [-.26, .26]) part(B.carPaint, BOXG, paint, side * .92, .661, rail, 0, 0, 0, .06, .48, .093);
  }
  part(B.paintFlat, BOXG, 0xc6b091, .48, .72, .527, 0, 0, 0, .23, .15, .005);
  for (let i = 0; i < 3; i++) part(B.paintFlat, BOXG, 0x57534b, .48, .682 + i * .03, .53, 0, 0, 0, .17 - (i % 2) * .03, .006, .002);
  return ranges;
}
export function addPlayground(B, x, y, z) {
  const K = new Kit(B, x, y, z, 0);
  const rail = 0x475d59, slide = 0x974e3d;
  for (const side of [-1, 1]) {
    K.g(B.paintFlat, CYL, side * .35, .871, -1.67, .034, 1.74, .034, rail);
    K.g(B.paintFlat, CYL, side * .35, .871, -2.48, .034, 1.74, .034, rail);
    K.g(B.carPaint, BOXG, side * .39, .952, -.24, .053, .17, 3.17, slide, 0, .51);
    for (const hz of [-1.57, -2.55]) K.g(B.paintFlat, CYL, side * .35, 1.97, hz, .022, .61, .022, rail);
    K.g(B.paintFlat, CYL, side * .35, 2.252, -2.07, .022, .98, .022, rail, 0, Math.PI / 2);
  }
  K.g(B.carPaint, BOXG, 0, .9, -.24, .76, .035, 3.17, slide, 0, .51);
  K.bx(B.wood, -.43, .43, 1.669, 1.742, -2.59, -1.61, 0x96784c);
  for (let i = 0; i < 6; i++) K.g(B.paintFlat, CYL, 0, .23 + i * .257, -2.54, .022, .68, .022, rail, 0, 0, Math.PI / 2);
  for (const side of [-1, 1]) for (const foot of [-1, 1]) {
    K.g(B.paintFlat, CYL, 4 + side * 1.65, 1.123, foot * .53, .047, 2.49, .047, rail, 0, -foot * .44);
    K.bx(B.concrete, 3.9 + side * 1.65, 4.1 + side * 1.65, -.035, .021, foot * 1.04 - .09, foot * 1.04 + .09, 0x8a867b);
  }
  K.g(B.paintFlat, CYL, 4, 2.31, 0, .05, 3.59, .05, rail, 0, 0, Math.PI / 2);
  for (const swing of [-.7, .7]) {
    K.bx(B.rubber, 4 + swing - .235, 4 + swing + .235, .538, .574, -.12, .12);
    for (const offset of [-.21, .21]) {
      K.g(B.chrome, CYL, 4 + swing + offset, 1.436, 0, .009, 1.731, .009);
      K.g(B.chrome, new THREE.TorusGeometry(.027, .007, 5, 10), 4 + swing + offset, 2.287, 0);
    }
  }
}
export function addBusStop(B, x, y, z, ry) {
  const K = new Kit(B, x, y, z, ry);
  const frame = 0x334240;
  K.bx(B.glassT, -1.52, 1.52, .34, 2.28, -.017, .017);
  K.bx(B.paintFlat, -1.62, 1.62, .27, .322, -.04, .04, frame);
  for (const sx of [-1.56, 0, 1.56]) K.g(B.paintFlat, BOXG, sx, 1.21, 0, .058, 2.42, .074, frame);
  K.g(B.paintFlat, BOXG, 0, 2.45, .34, 3.42, .075, 1.18, 0x6d7572, 0, .075);
  K.bx(B.paintFlat, -1.69, 1.69, 2.365, 2.475, .89, .96, frame);
  for (let i = 0; i < 4; i++) K.g(B.wood, BOXG, -.27, .49, .21 + i * .088, 1.95, .04, .073, 0x927761);
  for (const sx of [-1.13, .61]) K.g(B.paintFlat, BOXG, sx, .26, .31, .068, .46, .45, frame);
  K.bx(B.paintFlat, 1.03, 1.5, .95, 2.22, .034, .084, 0x4a5352);
  K.bx(B.plastic, 1.07, 1.46, 1.005, 2.17, .084, .092, 0xdcd4bc);
  for (let i = 0; i < 9; i++) {
    const len = .27 - (i % 3) * .038, height = 1.96 - i * .094;
    K.bx(B.paintFlat, 1.12, 1.12 + len, height, height + .013, .092, .097, 0x445a59);
  }
  K.bx(B.paintFlat, 1.09, 1.44, 2.09, 2.135, .092, .097, 0x406466);
}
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
// Farola de fundición. Los perfiles quedan dentro del radio del poste.
const lampProfile = points => new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),10);
const lampPost = lampProfile([[.149,-.18],[.149,.11],[.118,.16],[.108,.73],[.071,.81],[.046,5.47]]);
const lampArm = new THREE.TubeGeometry(new THREE.CubicBezierCurve3(
  new THREE.Vector3(0,5.45,0), new THREE.Vector3(0,6.22,0),
  new THREE.Vector3(0,6.22,1.15), new THREE.Vector3(0,5.91,1.15)
),7,.044,6,false);
const lampShade = lampProfile([[.325,0],[.325,.034],[.246,.074],[.147,.177],[.072,.194],[.065,.255],[0,.255]]);
const lampLens = lampProfile([[0,-.081],[.175,-.062],[.288,.008]]);
const lampPool = new THREE.PlaneGeometry(9,9);
export function addLamp(B, x, y, z, rot) {
  touchPush('farol', x, y, z, rot, { fn: 'lamp', a: [] });
  const K = new Kit(B,x,y,z,rot), iron = 0x35413e;
  K.g(B.paintFlat,lampPost,0,0,0,1,1,1,iron);
  K.g(B.paintFlat,lampArm,0,0,0,1,1,1,iron);
  K.g(B.paintFlat,lampShade,0,5.69,1.15,1,1,1,iron);
  K.g(B.paintFlat,CYL,0,.711,0,.116,.044,.116,0x897550);
  K.g(B.plastic,lampLens,0,5.69,1.15,1,1,1,0xfff4d0);
  if (B.winGlow) {
    K.g(B.winGlow,lampLens,0,5.685,1.15,1,1,1,0xffe6b0);
    K.g(B.lpool,lampPool,0,.06,1.4,1,1,1,0xffd8a0,0,-Math.PI/2);
  }
}
/* islas lejanas en el horizonte */
let horizonMats = [];
function makeHorizon() {
  // Dos cordones fuera del radio de juego. El primero tiene quebradas visibles
  // desde la costa. El segundo se funde con el cielo detrás de la línea de nieve.
  horizonMats = [];
  for (const far of [true, false]) {
    const segments = 864, bands = 16, positions = [], colors = [], indices = [];
    const rock = new THREE.Color(far ? 0x677e82 : 0x395949);
    const mist = new THREE.Color(far ? 0x9daeb2 : 0x849998);
    const snow = new THREE.Color(0xe3ebee);
    for (let i = 0; i <= segments; i++) {
      const a = i * Math.PI * 2 / segments;
      const dx = Math.cos(a), dz = Math.sin(a);
      const offset = far ? 37 : 0;
      const crest = fbm2(dx * 6 + offset, dz * 6 + 1.87);
      const crags = ridged((dx + 1.42) * 32, (dz + 1.65) * 32, 99, 3);
      const ridge = Math.pow(clamp(crest * 1.55, 0, 1.31), 2.15) * (0.57 + 0.51 * crags);
      const gap = smooth(0.03, 0.57, 0.42 + 0.51 * Math.sin(a * 3.0 + offset) + 0.23 * Math.sin(a * 7.0));
      const altitude = (far ? 206 : 99) * ridge * (0.12 + 0.88 * gap);
      for (let j = 0; j <= bands; j++) {
        const f = j / bands;
        const valley = fbm2(dx * 22 + f * 2.05 + offset, dz * 22 - f * 2.17);
        const erosion = ridged(dx * 96 + f * 3.2 + 106, dz * 96 + 110 - f * 4.8, 230, 2);
        const r = (far ? 2310 : 1250) + f * 485 + 138 * (valley - 0.5);
        const h = -20 + altitude * Math.pow(f, 1.32) * (0.70 + 0.47 * valley + 0.15 * erosion);
        positions.push(dx * r, h, dz * r);
        const shade = rock.clone().lerp(snow, far ? smooth(170, 214, h + valley * 34 + erosion * 31) : 0);
        // Los barrancos permanecen oscuros y la nieve se acumula en las mesetas.
        const cleft = smooth(0.44, 0.88, erosion) * smooth(16, 68, h);
        shade.multiplyScalar(1 - cleft * (far ? 0.21 : 0.28));
        shade.lerp(mist, 1.0 - 0.81 * smooth(0, 83, h)).multiplyScalar(0.79 + valley * 0.27 + 0.14 * erosion);
        colors.push(shade.r, shade.g, shade.b);
        if (j && i) {
          const v = i * (bands + 1) + j, b = v - bands - 1;
          indices.push(b - 1, v - 1, b, b, v - 1, v);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices); g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, fog: false, side: THREE.DoubleSide, envMapIntensity: 0.60 });
    // Las vetas se proyectan sobre la falda en metros, sin juntas en la cresta.
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.tCrag = weather;
      sh.vertexShader = 'varying vec3 vHill;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHill = position;');
      sh.fragmentShader = 'uniform sampler2D tCrag; varying vec3 vHill;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        vec4 vein = texture2D(tCrag, vHill.xz * 0.0023 + vHill.y * vec2(0.002, -0.0014));
        float folds = smoothstep(0.04, 0.42, vein.g);
        diffuseColor.rgb *= mix(1.0, 0.81 + folds * 0.12 + vein.b * 0.23, smoothstep(10.0, 86.0, vHill.y));`).replace('#include <opaque_fragment>', `
        outgoingLight = mix(outgoingLight, vec3(0.76, 0.98, 1.04) * diffuseColor.rgb * 2.6, 0.53);
        #include <opaque_fragment>`);
    };
    horizonMats.push([mat, mat.color.clone()]);
    const ridgeMesh = new THREE.Mesh(g, mat);
    ridgeMesh.layers.set(1); scene.add(ridgeMesh);
  }
}
const pick = (a) => a[Math.floor(rng() * a.length)];
const CAR_SHAPE = (() => {
  const s = new THREE.Shape(); const pts = [[-2.15, 0.32], [-2.18, 0.82], [-1.9, 0.96], [-1.22, 1.0], [-0.86, 1.44], [0.42, 1.48], [1.05, 1.0], [2.0, 0.9], [2.2, 0.68], [2.16, 0.32]];
  s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]); s.closePath(); return s;
})();
const CAR_GEO = (() => { const g = new THREE.ExtrudeGeometry(CAR_SHAPE, { depth: 1.64, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -0.82); return g; })();
export function addCar(B, x, y, z, rotY, colorHex) {
  touchPush('auto', x, y, z, rotY, { fn: 'car', a: [colorHex] });
  const base = mtx(x, y, z, 0, rotY), M4 = (lx, ly, lz, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => mtx(lx, ly, lz, rx, ry, rz, sx, sy, sz).premultiply(base);
  const car = addLitoral(B, base, colorHex);
  if (car) return car;
  // Modelo de emergencia para reconexiones sin acceso al GLB.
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
  // Parrilla delantera, matrícula, zócalos y montantes. Se ocultan con
  // la carrocería cuando se recolecta el auto.
  const trim = (x, y, z, w, h, d, c) => R.push(B.paintFlat.add(BOXG, M4(x, y, z, 0, 0, 0, w, h, d), c));
  trim(2.25, 0.63, 0, 0.073, 0.29, 1.62, 0x182327);
  trim(-2.225, 0.70, 0, 0.092, 0.30, 1.61, 0x2e2826);
  for (const sign of [-1, 1]) {
    trim(sign * 2.3, 0.365, 0, 0.092, 0.11, 1.63, 0x141a20);
    trim(sign * 2.32, 0.54, 0, 0.036, 0.14, 0.44, 0xcdc6a8);
    trim(0, 0.39, sign * 0.902, 1.95, 0.12, 0.05, 0x182326);
    trim(-0.16, 1.23, sign * 0.91, 0.12, 0.42, 0.03, 0x182326);
    trim(0.64, 1.11, sign * 0.96, 0.21, 0.12, 0.22, 0x253338);
  }
  for (const level of [0.65, 0.715]) trim(2.297, level, 0, 0.025, 0.026, 0.73, 0x8b9694);
  for (const bx of [-2.22, 2.24]) R.push(B.chrome.add(BOXG, M4(bx, 0.45, 0, 0, 0, 0, 0.1, 0.18, 1.7)));
  for (const lz of [-0.58, 0.58]) { R.push(B.plastic.add(BOXG, M4(2.30, 0.70, lz, 0, 0, 0, 0.045, 0.135, 0.34), 0xfffbe8)); R.push(B.plastic.add(BOXG, M4(-2.29, 0.74, lz, 0, 0, 0, 0.06, 0.15, 0.34), 0xc81818)); }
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
  const glider = makeGlider(pal); root.add(glider);
  root.userData.shadowR = 3.2; root.userData.shadowY = 1.1;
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
const distantSkins = new WeakMap(), skinLods = new WeakMap();
let skinsRequested = false;
// En Baja cada cuerpo comparte un segundo índice entre todos sus clones.
// Los vértices originales conservan su UV, pesos, huesos y animación.
async function prepareDistantSkins() {
  if (!HUM.ready || skinsRequested) return;
  skinsRequested = true;
  try {
    const { MeshoptSimplifier } = await import('three/addons/libs/meshopt_simplifier.module.js');
    if (!MeshoptSimplifier.supported) return;
    await MeshoptSimplifier.ready;
    const originals = new Set();
    for (const src of [HUM.s, HUM.m, HUM.x]) src.scene.traverse(o => {
      if (!o.isSkinnedMesh || Array.isArray(o.material)) return;
      const geo = o.geometry, pos = geo.attributes.position;
      if (geo.groups.length || Object.keys(geo.morphAttributes).length || pos.isInterleavedBufferAttribute) return;
      if (geo.index?.count > 3000 && pos.array instanceof Float32Array) originals.add(geo);
    });
    const reduce = (geo, ratio, err) => {
      const index = geo.index.array, triangles = Math.floor(index.length / 3 * ratio);
      const [reduced, got] = MeshoptSimplifier.simplify(index, geo.attributes.position.array, 3, triangles * 3, err);
      if (reduced.length > index.length * 0.85) return null; /* no ahorra nada: se queda el original */
      const lod = new THREE.BufferGeometry();
      for (const [key, attr] of Object.entries(geo.attributes)) lod.setAttribute(key, attr);
      lod.setIndex(new THREE.BufferAttribute(reduced, 1));
      lod.boundingSphere = geo.boundingSphere; lod.boundingBox = geo.boundingBox; lod.userData.shared = true;
      lod.userData.err = got;
      return lod;
    };
    /* distancia desde la que el error de forma mide menos de 0,2 píxeles en Alta
       (cuerpo de ~1,9 m, 1620 píxeles de alto, 72° de campo visual) */
    const safeD = (lod, min) => Math.max(min, (lod.userData.err || 0) * 1.9 * (1620 / (2 * Math.tan(THREE.MathUtils.degToRad(36)))) / 0.2);
    for (const geo of originals) {
      await new Promise(resolve => setTimeout(resolve, 0));
      const far = reduce(geo, 0.1, 0.015); if (far) distantSkins.set(geo, far);
      /* Alta y Media: dos niveles cuyo error de forma queda por debajo de un cuarto de píxel
         a la distancia en que se usan (7 mm desde 36 m y 18 mm desde 95 m) */
      await new Promise(resolve => setTimeout(resolve, 0));
      const l1 = reduce(geo, 0.4, 0.004), l2 = reduce(geo, 0.15, 0.01);
      if (l1) { const d1 = safeD(l1, 20); skinLods.set(geo, { l1, d1, l2: l2 || l1, d2: l2 ? Math.max(d1 + 15, safeD(l2, 45)) : Infinity }); }
    }
  } catch (e) { console.warn('ECO: se mantienen los modelos completos a distancia', e); }
}
export const humansReady = () => HUM.ready;
async function loadHumans() {
  const L = new GLTFLoader();
  const unpack = async (path) => {
    const b64 = (await import(path)).default, bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return L.parseAsync(u.buffer, '');
  };
  const [s, m, xb] = await Promise.all([unpack('./models/soldier.js'), unpack('./models/michelle.js'), unpack('./models/xbot.js')]);
  const prepM = (g) => g.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const mm = o.material; mm.envMapIntensity = 0.85;
    if (g === s) {
      const visor = /visor/i.test(mm.name);
      mm.roughness = visor ? 0.12 : 0.62;
      mm.metalness = visor ? 0.48 : 0;
      mm.envMapIntensity = visor ? 1.45 : 0.92;
      mm.normalScale.multiplyScalar(visor ? 0.42 : 1.18);
      if (!visor) mm.color.multiplyScalar(0.84);
    }
    for (const t of [mm.map, mm.normalMap, mm.roughnessMap, mm.specularColorMap]) if (t) t.anisotropy = ANISO;
  });
  prepM(s); prepM(m); prepM(xb);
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
    const tgt = SU.clone(m.scene), src = skin(SU.clone(s.scene));
    // La escena de Vanguard incluye tres falanges que no deforman la malla.
    // Solo el mezclador de la transferencia se enlaza a la malla, no a la escena.
    const clip = clipS(n);
    const tracks = clip.tracks.filter(t => THREE.PropertyBinding.findNode(src, THREE.PropertyBinding.parseTrackName(t.name).nodeName));
    const c = SU.retargetClip(skin(tgt), src, new THREE.AnimationClip(n, clip.duration, tracks), { hip: 'mixamorigHips', names, useFirstFramePosition: true });
    c.tracks = c.tracks.filter((t) => t.name.endsWith('.quaternion'));
    for (const t of c.tracks) t.name = t.name.replace(/^\.bones\[(.+)\]/, '$1');
    c.name = n; return c;
  };
  HUM.s = { scene: s.scene, h: 1.83, clips: { idle: clipS('Idle'), walk: clipS('Walk'), run: clipS('Run') } };
  HUM.m = { scene: m.scene, h: 1.66, clips: { idle: rt('Idle'), walk: rt('Walk'), run: rt('Run') } };
  const clipX = (n) => { const c = xb.animations.find((a) => a.name === n).clone(); const tr = c.tracks.find((t) => /Hips\.position$/.test(t.name)); if (tr) { const v = tr.values, x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; } } return c; };
  HUM.x = { scene: xb.scene, h: 1.8, clips: { idle: clipX('idle'), walk: clipX('walk'), run: clipX('run') } };
  /* las animaciones traen escala 1 en cada hueso: se sacan para que las contexturas no se pisen */
  for (const H of [HUM.s, HUM.x]) for (const c of Object.values(H.clips)) c.tracks = c.tracks.filter((t) => !t.name.endsWith('.scale'));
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
export const ACCESSORIES = ['gorra', 'casco', 'corona', 'orejas', 'halo', 'cuernos', 'antenas', 'sombrero', 'vincha', 'auriculares', 'cresta', 'gafas', 'bandana', 'chef', 'beanie', 'capucha', 'visor', 'galera', 'conico', 'piloto', 'flor', 'tiara'];
function makeAccessory(type, col, col2) {
  const g = new THREE.Group(), layers = new Map();
  const textile = ['gorra','sombrero','vincha','bandana','chef','beanie','capucha','galera','conico','piloto'].includes(type);
  const A = (geo,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1,c=col,glow=false,finish=null) => {
    const layer=glow?'glow':finish || (textile?'textile':'shell');
    if (!layers.has(layer)) layers.set(layer,[]);
    layers.get(layer).push([geo,mtx(x,y,z,rx,ry,rz,sx,sy,sz),glow?c:fabricTone(c,layer==='textile'?.65:.77)]);
  };
  const piping = (points,r,color,finish) => A(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),12,r,5),0,0,0,0,0,0,1,1,1,color,false,finish);
  const SPH = (r) => new THREE.SphereGeometry(r, 18, 12), CYLG = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), TOR = (R, r) => new THREE.TorusGeometry(R, r, 8, 28);
  if (type === 'gorra') {
    A(new THREE.SphereGeometry(.119,24,10,0,Math.PI*2,0,Math.PI/2),0,.115,0,0,0,0,1,.896,1.08);
    const outline=new THREE.Shape();
    outline.moveTo(-.097,0); outline.bezierCurveTo(-.102,.121,.102,.121,.097,0); outline.lineTo(-.097,0);
    const bill=new THREE.ExtrudeGeometry(outline,{depth:.005,bevelSize:.002,bevelThickness:.002,bevelSegments:1,curveSegments:18});
    const p=bill.attributes.position;
    for(let i=0;i<p.count;i++) p.setZ(i,p.getZ(i)+2.43*p.getX(i)**2);
    bill.computeVertexNormals();
    A(bill,0,.124,.079,Math.PI/2+.066,0,0,1,1,1,col2);
    for(let i=0;i<6;i++) {
      const a=(i+.5)*Math.PI/3;
      piping(Array.from({length:6},(_,k)=>{
        const f=k*Math.PI/10;
        return [.12*Math.cos(f)*Math.cos(a),.115+.108*Math.sin(f),.129*Math.cos(f)*Math.sin(a)];
      }),.0014,col2);
    }
    A(CYLG(.011,.012,.009),0,.225,0,0,0,0,1,1,1,col2);
    A(new THREE.TorusGeometry(.118,.004,5,28),0,.116,0,Math.PI/2,0,0,1,1.08,1,col2);
    A(new RoundedBoxGeometry(.055,.034,.009,1,.004),0,.154,.12,-.31,0,0,1,1,1,0x8e5632);
    A(new THREE.BoxGeometry(.034,.005,.003),0,.154,.126,-.31,0,0,1,1,1,0xe4d0ac);
  }
  else if (type === 'casco') { A(new THREE.SphereGeometry(0.145, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), 0, 0.07, 0); A(new THREE.BoxGeometry(0.2, 0.06, 0.03), 0, 0.09, 0.13, 0.15, 0, 0, 1, 1, 1, col2); }
  else if (type === 'corona') { A(CYLG(0.1, 0.09, 0.06, 20), 0, 0.2, 0, 0, 0, 0, 1, 1, 1, 0xe0b040); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; A(new THREE.ConeGeometry(0.022, 0.07, 6), Math.cos(a) * 0.09, 0.26, Math.sin(a) * 0.09, 0, 0, 0, 1, 1, 1, 0xe0b040); A(SPH(0.014), Math.cos(a) * 0.098, 0.2, Math.sin(a) * 0.098, 0, 0, 0, 1, 1, 1, col); } }
  else if (type === 'orejas') { for (const sx of [-1, 1]) { A(new THREE.ConeGeometry(0.045, 0.13, 10), sx * 0.07, 0.24, -0.01, 0, 0, -sx * 0.35); A(new THREE.ConeGeometry(0.025, 0.08, 8), sx * 0.069, 0.235, 0.012, 0, 0, -sx * 0.35, 1, 1, 0.5, col2); } }
  else if (type === 'halo') { A(TOR(0.12, 0.014), 0, 0.31, 0, Math.PI / 2, 0, 0, 1, 1, 1, col, true); }
  else if (type === 'cuernos') { for (const sx of [-1, 1]) { A(new THREE.ConeGeometry(0.03, 0.16, 10), sx * 0.08, 0.22, 0.02, 0.3, 0, -sx * 0.6, 1, 1, 1, col2); } }
  else if (type === 'antenas') { for (const sx of [-1, 1]) { A(CYLG(0.006, 0.006, 0.16, 6), sx * 0.05, 0.27, 0, 0, 0, -sx * 0.25, 1, 1, 1, 0x2a2d31); A(SPH(0.025), sx * 0.07, 0.35, 0, 0, 0, 0, 1, 1, 1, col, true); } }
  else if (type === 'sombrero') {
    const profile=[[.102,.137],[.116,.146],[.118,.182],[.103,.249],[.097,.261],[.076,.268],[.042,.246],[0,.244]];
    A(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),32),0,0,0,0,0,0,1,1,1.06);
    const brim=new THREE.RingGeometry(.091,.191,42,5), p=brim.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i), z=p.getY(i);
      p.setZ(i,.81*x*x-.29*z*z+.006*Math.sin(z*33));
    }
    brim.computeVertexNormals();
    A(brim,0,.147,0,-Math.PI/2,0,0,1,1.09,1);
    A(CYLG(.116,.121,.04,32),0,.174,0,0,0,0,1,1,1.06,col2);
    A(new RoundedBoxGeometry(.009,.032,.043,1,.003),-.121,.174,0,0,0,0,1,1,1,0xb59358,false,'alloy');
    A(new THREE.BoxGeometry(.003,.018,.03),-.127,.174,0,0,0,0,1,1,1,col2);
  }
  else if (type === 'vincha') { A(TOR(0.108, 0.016), 0, 0.12, 0.005, Math.PI / 2 - 0.15, 0, 0); A(new THREE.BoxGeometry(0.05, 0.05, 0.02), 0, 0.14, 0.11, 0, 0, 0.78, 1, 1, 1, col2); }
  else if (type === 'auriculares') {
    const dark=0x222529;
    A(new THREE.TorusGeometry(.134,.013,8,26,Math.PI),0,.094,0,0,0,0,1,1.13,1.58,dark);
    A(new THREE.TorusGeometry(.136,.006,6,24,Math.PI*.8),0,.096,0,0,0,.314,1,1.15,2.03,col);
    for(const sign of [-1,1]) {
      const disk=(x,r,d,c,finish='shell')=>A(CYLG(r,r,d,22),sign*x,.086,0,0,0,Math.PI/2,1.14,1,1,c,false,finish);
      disk(.114,.055,.033,dark,'textile');
      disk(.137,.054,.019,col2);
      disk(.149,.045,.009,0xb6b8b9,'alloy');
      disk(.155,.041,.01,col);
      disk(.161,.018,.005,dark);
      for(let k=-1;k<=1;k++) A(new THREE.BoxGeometry(.004,.018-.005*Math.abs(k),.0028),sign*.164,.086,k*.006,0,0,0,1,1,1,0xe6d4b2);
      A(new RoundedBoxGeometry(.016,.061,.036,1,.006),sign*.136,.141,0,0,0,0,1,1,1,dark);
    }
  }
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
  // Una malla por acabado, compartida entre todas las piezas del accesorio.
  for(const [kind,pieces] of layers) {
    const key='head-'+kind;
    let mat=accMats.get(key);
    if(!mat) {
      if(kind==='glow') mat=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
      else if(kind==='textile') mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,normalMap:T.fabric.nmap,normalScale:new THREE.Vector2(.19,.19),roughness:.85});
      else mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:kind==='alloy'?.26:.44,metalness:kind==='alloy'?.81:.17});
      accMats.set(key,mat);
    }
    const mesh=new THREE.Mesh(mergeColored(pieces),mat);
    mesh.castShadow=mesh.receiveShadow=true;
    g.add(mesh);
  }
  return g;
}
/* ---------- disfraces: cabezas grandes que reemplazan la cabeza del cuerpo base ---------- */
/* Origen en el hueso de la cabeza: +y arriba, +z adelante, en metros. top = altura donde va un sombrero. */
const HAT_OK = new Set(['corona', 'halo', 'tiara', 'sombrero', 'galera', 'conico', 'gorra', 'chef', 'beanie']);
export const HEADS = {
  oso: 'Cabeza de Oso', gato: 'Cabeza de Gato', rana: 'Cabeza de Rana', dino: 'Cabeza de Dino', pulpo: 'Cabeza de Pulpo',
  calabaza: 'Calabaza', tele: 'Cabeza de Tele', escafandra: 'Escafandra', astronauta: 'Casco Espacial', yelmo: 'Yelmo',
  pollito: 'Cabeza de Pollito', panda: 'Cabeza de Panda', zorro: 'Cabeza de Zorro', buho: 'Cabeza de Búho', tiburon: 'Cabeza de Tiburón',
  unicornio: 'Cabeza de Unicornio', hongo: 'Hongo', abeja: 'Cabeza de Abeja', pinguino: 'Cabeza de Pingüino', estrella: 'Estrella',
  cubo: 'Cabeza Cubo', yeti: 'Cabeza de Yeti', leon: 'Melena de León', mono: 'Cabeza de Mono', perro: 'Cabeza de Perro', alien: 'Cabeza de Alien', conejo: 'Orejas de Conejo',
};
export const FACES = { barba: 'Barba', bigote: 'Bigote', nariz: 'Nariz de payaso', parche: 'Parche', mascara: 'Máscara ninja', antifaz: 'Antifaz' };
function headKit(textile) {
  const layers = new Map();
  const A = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, c = 0xffffff, layer = textile ? 'textile' : 'shell') => {
    if (!layers.has(layer)) layers.set(layer, []);
    layers.get(layer).push([geo, mtx(x, y, z, rx, ry, rz, sx, sy, sz), layer === 'glow' ? c : fabricTone(c, layer === 'textile' ? 0.7 : layer === 'gloss' ? 1 : 0.8)]);
  };
  const S = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h), C = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n), K = (r, h, n = 12) => new THREE.ConeGeometry(r, h, n);
  /* ojo de dibujito: blanco, pupila y brillo */
  const eye = (x, y, z, r = 0.032, iris = 0x1a1a1a, look = 1) => {
    A(S(r, 14, 10), x, y, z, 0, 0, 0, 1, 1, 0.7, 0xffffff, 'gloss');
    A(S(r * 0.58, 12, 8), x * (1 + 0.04 * look), y, z + r * 0.48, 0, 0, 0, 1, 1, 0.6, iris, 'gloss');
    A(S(r * 0.18, 8, 6), x + r * 0.2, y + r * 0.25, z + r * 0.78, 0, 0, 0, 1, 1, 1, 0xffffff, 'glow');
  };
  const build = (g) => {
    for (const [kind, pieces] of layers) {
      const key = 'head-' + kind; let mat = accMats.get(key);
      if (!mat) {
        if (kind === 'glow') mat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
        else if (kind === 'textile') mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, normalMap: T.fabric.nmap, normalScale: new THREE.Vector2(0.19, 0.19), roughness: 0.85 });
        else if (kind === 'gloss') mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.05 });
        else mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'alloy' ? 0.26 : 0.44, metalness: kind === 'alloy' ? 0.81 : 0.17 });
        accMats.set(key, mat);
      }
      const mesh = new THREE.Mesh(mergeColored(pieces), mat); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
    }
    return g;
  };
  return { A, S, C, K, eye, build };
}
const lighten = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(1, 1, 1), k).getHex();
const darken = (hex, k) => new THREE.Color(hex).multiplyScalar(1 - k).getHex();
function makeCostumeHead(type, p1, p2, ac) {
  const g = new THREE.Group();
  const shellTypes = ['tele', 'escafandra', 'astronauta', 'yelmo', 'hongo', 'estrella', 'cubo', 'calabaza', 'alien'];
  const { A, S, C, K, eye, build } = headKit(!shellTypes.includes(type));
  let top = 0.34;
  const dark = 0x1c1c22, pink = 0xff8aa8;
  if (type === 'oso' || type === 'panda') {
    const fur = type === 'panda' ? 0xf4f4f0 : p1, ear = type === 'panda' ? 0x1e1e22 : p1;
    A(S(0.2), 0, 0.13, 0, 0, 0, 0, 1, 0.95, 0.95, fur);
    for (const sx of [-1, 1]) { A(S(0.07), sx * 0.15, 0.29, -0.02, 0, 0, 0, 1, 1, 0.7, ear); A(S(0.04), sx * 0.15, 0.29, 0.02, 0, 0, 0, 1, 1, 0.5, type === 'panda' ? 0x3a3a40 : lighten(p1, 0.45)); }
    A(S(0.09), 0, 0.075, 0.15, 0, 0, 0, 1.15, 0.8, 0.75, type === 'panda' ? 0xffffff : lighten(p1, 0.55));
    A(S(0.032), 0, 0.1, 0.225, 0, 0, 0, 1.3, 0.9, 0.9, dark, 'gloss');
    if (type === 'panda') for (const sx of [-1, 1]) A(S(0.055), sx * 0.08, 0.165, 0.15, 0, 0, sx * 0.5, 0.8, 1.15, 0.5, 0x1e1e22);
    for (const sx of [-1, 1]) eye(sx * 0.078, 0.17, 0.175, 0.028);
    A(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), 0, 0.055, 0.218, Math.PI, 0, 0, 1, 1, 1, dark);
  }
  else if (type === 'gato' || type === 'zorro') {
    const fox = type === 'zorro', fur = p1;
    A(S(0.19), 0, 0.13, 0, 0, 0, 0, 1, 0.95, 0.95, fur);
    for (const sx of [-1, 1]) { A(K(fox ? 0.08 : 0.07, fox ? 0.19 : 0.14, 4), sx * 0.12, fox ? 0.32 : 0.3, -0.01, 0, Math.PI / 4, -sx * 0.32, 1, 1, 0.45, fur); A(K(0.04, 0.1, 4), sx * 0.118, 0.3, 0.012, 0, Math.PI / 4, -sx * 0.32, 1, 1, 0.3, fox ? 0x2a1c14 : pink); }
    if (fox) { A(K(0.085, 0.2, 14), 0, 0.08, 0.2, Math.PI / 2, 0, 0, 1, 1, 0.75, fur); A(S(0.07), 0, 0.05, 0.16, 0, 0, 0, 1.4, 0.6, 1, 0xffffff); A(S(0.026), 0, 0.085, 0.3, 0, 0, 0, 1, 1, 1, dark, 'gloss'); for (const sx of [-1, 1]) A(S(0.075), sx * 0.12, 0.08, 0.1, 0, 0, 0, 0.9, 0.8, 0.8, 0xffffff); }
    else { for (const sx of [-1, 1]) A(S(0.045), sx * 0.035, 0.07, 0.17, 0, 0, 0, 1, 0.8, 0.8, lighten(p1, 0.6)); A(K(0.02, 0.025, 3), 0, 0.1, 0.205, Math.PI, 0, 0, 1, 1, 1, pink, 'gloss'); for (const sx of [-1, 1]) for (let i = -1; i <= 1; i++) A(C(0.002, 0.002, 0.12, 4), sx * 0.12, 0.075 + i * 0.018, 0.17, 0, 0, Math.PI / 2 + i * 0.15 * sx, 1, 1, 1, 0xf0f0f0, 'glow'); }
    for (const sx of [-1, 1]) eye(sx * 0.075, 0.17, 0.155, 0.032, fox ? 0x3a2410 : ac);
  }
  else if (type === 'rana') {
    A(S(0.21), 0, 0.1, 0, 0, 0, 0, 1.15, 0.78, 1, p1);
    A(S(0.19), 0, 0.06, 0.02, 0, 0, 0, 1.1, 0.5, 0.95, lighten(p1, 0.5));
    for (const sx of [-1, 1]) { A(S(0.072), sx * 0.11, 0.23, 0.07, 0, 0, 0, 1, 0.9, 1, p1); eye(sx * 0.11, 0.245, 0.115, 0.05, dark); A(S(0.03), sx * 0.15, 0.07, 0.16, 0, 0, 0, 1, 0.6, 0.4, pink); }
    A(new THREE.TorusGeometry(0.12, 0.008, 6, 24, Math.PI * 0.8), 0, 0.105, 0.115, Math.PI / 2 + 0.25, 0, Math.PI * 1.1, 1, 1.3, 1, darken(p1, 0.6));
    top = 0.3;
  }
  else if (type === 'dino') {
    A(S(0.17), 0, 0.15, -0.02, 0, 0, 0, 1, 1, 1, p1);
    A(new RoundedBoxGeometry(0.24, 0.15, 0.24, 3, 0.06), 0, 0.1, 0.14, 0, 0, 0, 1, 1, 1, p1);
    A(new RoundedBoxGeometry(0.22, 0.05, 0.2, 2, 0.022), 0, 0.03, 0.12, 0, 0, 0, 1, 1, 1, lighten(p1, 0.45));
    for (let i = -3; i <= 3; i++) A(K(0.012, 0.03, 4), i * 0.028, 0.06, 0.248, Math.PI, 0, 0, 1, 1, 1, 0xffffff, 'gloss');
    for (const sx of [-1, 1]) A(S(0.012), sx * 0.04, 0.15, 0.262, 0, 0, 0, 1, 1, 1, dark, 'gloss');
    for (let i = 0; i < 5; i++) A(K(0.04 - i * 0.004, 0.09 - i * 0.008, 4), 0, 0.31 - i * 0.035, -0.04 - i * 0.06, -0.5 - i * 0.25, 0, 0, 0.45, 1, 1, p2);
    for (const sx of [-1, 1]) eye(sx * 0.085, 0.215, 0.1, 0.034, ac);
  }
  else if (type === 'pulpo') {
    A(S(0.22, 22, 16), 0, 0.19, -0.03, -0.2, 0, 0, 1, 1.15, 1, p1);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.16 + (i % 3) * 0.08; A(S(0.025 + (i % 2) * 0.012), Math.sin(a) * 0.2, y, Math.cos(a) * 0.19 - 0.03, 0, 0, 0, 1, 1, 0.45, p2); }
    for (const sx of [-1, 1]) eye(sx * 0.085, 0.13, 0.17, 0.045, dark);
    A(S(0.03), 0, 0.05, 0.19, 0, 0, 0, 1, 0.7, 0.8, darken(p1, 0.3));
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; A(C(0.03, 0.012, 0.14, 8), Math.cos(a) * 0.13, -0.02, Math.sin(a) * 0.12, Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4, 1, 1, 1, p1); }
    top = 0.44;
  }
  else if (type === 'calabaza') {
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; A(S(0.12, 16, 12), Math.cos(a) * 0.1, 0.13, Math.sin(a) * 0.1, 0, -a, 0, 0.85, 1.25, 1.05, i % 2 ? p1 : darken(p1, 0.12)); }
    A(C(0.018, 0.026, 0.09, 8), 0, 0.31, 0, 0.2, 0, 0.15, 1, 1, 1, 0x4a6a2a);
    const glow = new THREE.Color(ac).multiplyScalar(2.2);
    for (const sx of [-1, 1]) A(K(0.035, 0.05, 3), sx * 0.075, 0.18, 0.205, Math.PI / 2, 0, 0, 1, 1, 0.6, glow, 'glow');
    for (let i = -2; i <= 2; i++) A(K(0.02, 0.035, 3), i * 0.035, 0.07 + (i % 2 ? 0.012 : 0), 0.205 - Math.abs(i) * 0.012, Math.PI / 2 + (i % 2 ? Math.PI : 0), 0, 0, 1, 1, 0.5, glow, 'glow');
    top = 0.3;
  }
  else if (type === 'tele') {
    A(new RoundedBoxGeometry(0.36, 0.28, 0.26, 3, 0.04), 0, 0.14, 0, 0, 0, 0, 1, 1, 1, p2);
    A(new RoundedBoxGeometry(0.29, 0.21, 0.02, 2, 0.02), 0, 0.14, 0.125, 0, 0, 0, 1, 1, 1, 0x101418, 'gloss');
    const sc = new THREE.Color(ac).multiplyScalar(2);
    for (const sx of [-1, 1]) A(new THREE.BoxGeometry(0.045, 0.06, 0.005), sx * 0.06, 0.17, 0.137, 0, 0, 0, 1, 1, 1, sc, 'glow');
    A(new THREE.TorusGeometry(0.05, 0.008, 6, 16, Math.PI), 0, 0.11, 0.137, Math.PI, 0, 0, 1, 0.7, 1, sc, 'glow');
    for (const sx of [-1, 1]) { A(C(0.004, 0.004, 0.14, 6), sx * 0.06, 0.33, 0, 0, 0, -sx * 0.4, 1, 1, 1, 0x9aa0a8, 'alloy'); A(S(0.018), sx * 0.09, 0.39, 0, 0, 0, 0, 1, 1, 1, sc, 'glow'); A(C(0.03, 0.03, 0.025, 14), sx * 0.185, 0.14, 0, 0, 0, Math.PI / 2, 1, 1, 1, p1); }
    top = 0.28;
  }
  else if (type === 'escafandra' || type === 'astronauta') {
    const space = type === 'astronauta', col = space ? 0xf2f4f6 : 0xc89a3a;
    A(S(0.2, 24, 18), 0, 0.13, 0, 0, 0, 0, 1, 1, 1, col, space ? 'shell' : 'alloy');
    if (space) { A(new THREE.SphereGeometry(0.205, 24, 14, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.27, Math.PI * 0.36), 0, 0.13, 0, 0, 0, 0, 1, 1, 1, 0x1a2230, 'gloss'); A(S(0.03), 0.07, 0.19, 0.17, 0, 0, 0, 1, 0.6, 0.4, 0xffffff, 'glow'); for (const sx of [-1, 1]) A(C(0.045, 0.045, 0.04, 16), sx * 0.2, 0.13, 0, 0, 0, Math.PI / 2, 1, 1, 1, p1); A(C(0.005, 0.005, 0.12, 6), 0.1, 0.33, -0.05, 0, 0, -0.3, 1, 1, 1, 0x9aa0a8, 'alloy'); A(S(0.015), 0.12, 0.39, -0.05, 0, 0, 0, 1, 1, 1, new THREE.Color(ac).multiplyScalar(2), 'glow'); }
    else {
      A(new THREE.TorusGeometry(0.085, 0.018, 8, 24), 0, 0.13, 0.18, 0, 0, 0, 1, 1, 1, 0xa8782a, 'alloy'); A(C(0.08, 0.08, 0.01, 20), 0, 0.13, 0.19, Math.PI / 2, 0, 0, 1, 1, 1, 0x20343a, 'gloss');
      for (const sx of [-1, 1]) { A(new THREE.TorusGeometry(0.045, 0.012, 6, 16), sx * 0.17, 0.14, 0.06, 0, sx * 1.15, 0, 1, 1, 1, 0xa8782a, 'alloy'); A(C(0.04, 0.04, 0.01, 14), sx * 0.175, 0.14, 0.065, Math.PI / 2, 0, sx * 1.15, 1, 1, 1, 0x20343a, 'gloss'); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; A(S(0.012, 8, 6), Math.cos(a) * 0.105, 0.13 + Math.sin(a) * 0.105, 0.17, 0, 0, 0, 1, 1, 1, 0xd8b060, 'alloy'); }
      A(C(0.025, 0.03, 0.05, 10), 0, 0.33, -0.04, -0.3, 0, 0, 1, 1, 1, 0xa8782a, 'alloy');
      A(C(0.2, 0.22, 0.05, 24), 0, -0.05, 0, 0, 0, 0, 1, 1, 1, p2, 'shell');
    }
  }
  else if (type === 'yelmo') {
    A(C(0.165, 0.17, 0.3, 24), 0, 0.12, 0, 0, 0, 0, 1, 1, 1.05, 0xb8bec6, 'alloy');
    A(new THREE.SphereGeometry(0.165, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.27, 0, 0, 0, 0, 1, 0.55, 1.05, 0xb8bec6, 'alloy');
    A(new THREE.BoxGeometry(0.26, 0.025, 0.02), 0, 0.17, 0.172, 0, 0, 0, 1, 1, 1, 0x0c0c10, 'gloss');
    A(new THREE.BoxGeometry(0.02, 0.2, 0.025), 0, 0.12, 0.17, 0, 0, 0, 1, 1, 1, p2, 'alloy');
    for (let i = 0; i < 6; i++) A(S(0.008, 6, 4), (i % 3 - 1) * 0.03 + 0.07, 0.07 - Math.floor(i / 3) * 0.03, 0.172, 0, 0, 0, 1, 1, 1, 0x0c0c10, 'gloss');
    for (let i = 0; i < 6; i++) A(S(0.045 - i * 0.003, 10, 8), 0, 0.37 + Math.sin(i * 0.5) * 0.03, 0.04 - i * 0.05, 0, 0, 0, 0.8, 1, 1.2, ac, 'textile');
    top = 0.36;
  }
  else if (type === 'pollito' || type === 'pinguino') {
    const peng = type === 'pinguino';
    A(S(0.2), 0, 0.13, 0, 0, 0, 0, 1, 1, 0.95, peng ? 0x1e2128 : 0xffd84a);
    if (peng) A(S(0.17), 0, 0.12, 0.05, 0, 0, 0, 1, 0.95, 0.9, 0xf6f6f2);
    else for (let i = -1; i <= 1; i++) A(K(0.025, 0.08, 8), i * 0.03, 0.34, 0, 0, 0, -i * 0.4, 1, 1, 1, 0xffd84a);
    A(K(0.045, 0.09, 12), 0, 0.1, 0.22, Math.PI / 2, 0, 0, 1, 1, 0.6, 0xff9a2a, 'gloss');
    A(K(0.04, 0.07, 12), 0, 0.075, 0.21, Math.PI / 2 + 0.25, 0, 0, 1, 1, 0.5, 0xe07a1a, 'gloss');
    for (const sx of [-1, 1]) eye(sx * 0.075, 0.17, 0.165, 0.03);
    if (!peng) for (const sx of [-1, 1]) A(S(0.03), sx * 0.13, 0.08, 0.14, 0, 0, 0, 1, 0.6, 0.4, 0xff9a8a);
    else A(C(0.21, 0.21, 0.07, 22, 1), 0, -0.02, 0, 0, 0, 0, 1, 1, 1, p1);
  }
  else if (type === 'buho') {
    A(S(0.2), 0, 0.13, 0, 0, 0, 0, 1.05, 1, 0.95, p1);
    for (const sx of [-1, 1]) { A(C(0.075, 0.075, 0.02, 20), sx * 0.08, 0.15, 0.165, Math.PI / 2, 0, 0, 1, 1, 1, lighten(p1, 0.7)); eye(sx * 0.08, 0.15, 0.175, 0.05, 0x1a1a1a); A(K(0.04, 0.12, 4), sx * 0.13, 0.32, 0, 0, 0, -sx * 0.45, 1, 1, 0.5, darken(p1, 0.2)); }
    A(K(0.025, 0.06, 4), 0, 0.09, 0.2, Math.PI / 2 + 0.6, 0, 0, 1, 1, 0.8, 0xf2b030, 'gloss');
    for (let i = 0; i < 5; i++) A(K(0.04, 0.06, 3), (i - 2) * 0.06, 0.03, 0.16 - Math.abs(i - 2) * 0.02, Math.PI, 0, 0, 1, 1, 0.4, p2);
  }
  else if (type === 'tiburon') {
    A(S(0.19), 0, 0.14, -0.02, 0, 0, 0, 1, 1, 1.25, p1);
    A(S(0.17), 0, 0.07, 0.02, 0, 0, 0, 1, 0.6, 1.2, 0xf2f2ee);
    A(K(0.08, 0.2, 3), 0, 0.36, -0.06, -0.25, 0, 0, 0.35, 1, 1.4, p1);
    A(new THREE.TorusGeometry(0.11, 0.022, 6, 22, Math.PI), 0, 0.09, 0.15, Math.PI + 0.25, 0, 0, 1, 0.7, 1, 0x5a1a22);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.1 + i * 0.1); A(K(0.012, 0.03, 4), Math.cos(a) * 0.105, 0.09 - Math.sin(a) * 0.06, 0.2, 0, 0, 0, 1, 1, 1, 0xffffff, 'gloss'); }
    for (const sx of [-1, 1]) eye(sx * 0.12, 0.19, 0.13, 0.026, 0x101014);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) A(new THREE.BoxGeometry(0.004, 0.05, 0.02), sx * 0.185, 0.13, -0.02 - i * 0.04, 0, 0, 0, 1, 1, 1, darken(p1, 0.4));
  }
  else if (type === 'unicornio') {
    A(S(0.19), 0, 0.14, -0.01, 0, 0, 0, 1, 1, 1, lighten(p1, 0.55));
    A(S(0.11), 0, 0.07, 0.15, 0, 0, 0, 1.05, 0.85, 1, lighten(p1, 0.75));
    for (const sx of [-1, 1]) { A(S(0.012), sx * 0.04, 0.08, 0.255, 0, 0, 0, 1, 1, 1, darken(p1, 0.5)); eye(sx * 0.09, 0.19, 0.14, 0.03, ac); A(K(0.04, 0.1, 6), sx * 0.1, 0.32, -0.02, 0, 0, -sx * 0.3, 1, 1, 0.6, lighten(p1, 0.55)); }
    const horn = new THREE.Color(0xffd23f).multiplyScalar(1.6);
    A(K(0.032, 0.19, 14), 0, 0.39, 0.05, 0.25, 0, 0, 1, 1, 1, horn, 'glow');
    const mane = [ac, p2, 0xff7ab8, 0x7ad8ff, 0xffe06a];
    for (let i = 0; i < 7; i++) A(S(0.05, 10, 8), 0, 0.33 - i * 0.045, -0.05 - i * 0.03, 0, 0, 0, 0.75, 1, 1.1, mane[i % mane.length]);
  }
  else if (type === 'hongo') {
    A(C(0.13, 0.15, 0.22, 20), 0, 0.09, 0, 0, 0, 0, 1, 1, 1, 0xf2e6cc);
    A(new THREE.SphereGeometry(0.27, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.19, 0, 0, 0, 0, 1, 0.62, 1, p1);
    A(C(0.27, 0.22, 0.03, 24), 0, 0.19, 0, 0, 0, 0, 1, 1, 1, lighten(p1, 0.5));
    for (let i = 0; i < 8; i++) { const a = i * 2.3, r = 0.12 + (i % 3) * 0.04; A(S(0.03 + (i % 2) * 0.012), Math.cos(a) * r, 0.19 + Math.sqrt(Math.max(0, 0.073 - r * r)) * 0.62 + 0.005, Math.sin(a) * r, 0, 0, 0, 1, 0.35, 1, 0xffffff); }
    for (const sx of [-1, 1]) eye(sx * 0.055, 0.12, 0.135, 0.025);
    A(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), 0, 0.07, 0.145, Math.PI, 0, 0, 1, 1, 1, dark);
    top = 0.36;
  }
  else if (type === 'abeja') {
    A(S(0.2), 0, 0.13, 0, 0, 0, 0, 1, 1, 0.97, 0xffc81a);
    for (const y of [0.06, 0.2]) A(new THREE.TorusGeometry(Math.sqrt(0.04 - (y - 0.13) ** 2), 0.022, 8, 28), 0, y, 0, Math.PI / 2, 0, 0, 1, 1, 0.97, 0x1e1e22);
    for (const sx of [-1, 1]) { eye(sx * 0.08, 0.15, 0.165, 0.04); A(C(0.005, 0.005, 0.16, 6), sx * 0.06, 0.37, 0.02, 0.2, 0, -sx * 0.35, 1, 1, 1, 0x1e1e22); A(S(0.025), sx * 0.09, 0.45, 0.04, 0, 0, 0, 1, 1, 1, 0x1e1e22); }
    A(new THREE.TorusGeometry(0.035, 0.006, 6, 12, Math.PI), 0, 0.075, 0.19, Math.PI, 0, 0, 1, 1, 1, 0x1e1e22);
    top = 0.32;
  }
  else if (type === 'estrella') {
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.11 : 0.25; i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.13, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 3 }); geo.translate(0, 0, -0.065);
    A(geo, 0, 0.15, 0, 0, 0, 0, 1, 1, 1, ac);
    for (const sx of [-1, 1]) eye(sx * 0.05, 0.17, 0.1, 0.028);
    A(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), 0, 0.11, 0.1, Math.PI, 0, 0, 1, 1, 1, dark);
    top = 0.38;
  }
  else if (type === 'cubo') {
    A(new RoundedBoxGeometry(0.32, 0.32, 0.32, 2, 0.025), 0, 0.14, 0, 0, 0, 0, 1, 1, 1, p1);
    for (let i = 0; i < 4; i++) A(new THREE.BoxGeometry(0.32, 0.06, 0.322), 0, 0.29 - i * 0.012, 0, 0, 0, 0, 1 + i * 0.005, 1, 1 + i * 0.005, i % 2 ? p2 : darken(p2, 0.15));
    for (const sx of [-1, 1]) { A(new THREE.BoxGeometry(0.06, 0.06, 0.01), sx * 0.07, 0.15, 0.162, 0, 0, 0, 1, 1, 1, 0xffffff, 'gloss'); A(new THREE.BoxGeometry(0.03, 0.03, 0.01), sx * 0.055, 0.145, 0.167, 0, 0, 0, 1, 1, 1, 0x101014, 'gloss'); }
    A(new THREE.BoxGeometry(0.1, 0.025, 0.01), 0, 0.06, 0.162, 0, 0, 0, 1, 1, 1, darken(p1, 0.55), 'gloss');
    top = 0.32;
  }
  else if (type === 'yeti') {
    const fur = lighten(p1, 0.72);
    A(S(0.2), 0, 0.14, 0, 0, 0, 0, 1, 1, 0.95, fur);
    for (let i = 0; i < 14; i++) { const a = i * 2.4, b = 0.35 + (i % 4) * 0.3; A(S(0.06, 10, 8), Math.sin(a) * Math.sin(b * 2) * 0.17, 0.14 + Math.cos(b * 2) * 0.17, Math.cos(a) * Math.sin(b * 2) * 0.15 - 0.02, 0, 0, 0, 1, 1, 1, fur); }
    A(S(0.12), 0, 0.12, 0.11, 0, 0, 0, 1.05, 1, 0.7, 0x5a6a8a);
    for (const sx of [-1, 1]) { eye(sx * 0.045, 0.15, 0.185, 0.024); A(K(0.03, 0.09, 8), sx * 0.13, 0.32, 0, 0, 0, -sx * 0.7, 1, 1, 1, 0xe8e0c8, 'gloss'); }
    A(new RoundedBoxGeometry(0.08, 0.025, 0.02, 1, 0.008), 0, 0.08, 0.19, 0, 0, 0, 1, 1, 1, 0x2a2a34);
    for (const sx of [-1, 1]) A(K(0.009, 0.02, 4), sx * 0.022, 0.07, 0.2, Math.PI, 0, 0, 1, 1, 1, 0xffffff, 'gloss');
  }
  else if (type === 'leon') {
    const fur = p1, mane = darken(p1, 0.35);
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; A(S(0.075, 10, 8), Math.sin(a) * 0.19, 0.14 + Math.cos(a) * 0.19, -0.04, 0, 0, 0, 1, 1, 0.8, i % 2 ? mane : darken(mane, 0.15)); }
    A(S(0.17), 0, 0.14, 0.02, 0, 0, 0, 1, 1, 0.95, fur);
    A(S(0.08), 0, 0.08, 0.15, 0, 0, 0, 1.25, 0.85, 0.8, lighten(fur, 0.45));
    A(S(0.03), 0, 0.11, 0.215, 0, 0, 0, 1.3, 0.9, 0.9, 0x3a2418, 'gloss');
    for (const sx of [-1, 1]) { eye(sx * 0.065, 0.17, 0.155, 0.027, 0x6a4a10); A(S(0.045), sx * 0.13, 0.28, 0.0, 0, 0, 0, 1, 1, 0.6, fur); }
    A(new THREE.TorusGeometry(0.03, 0.006, 6, 12, Math.PI), 0, 0.055, 0.205, Math.PI, 0, 0, 1, 1, 1, 0x3a2418);
    top = 0.38;
  }
  else if (type === 'mono') {
    const fur = p1, face = 0xe8c8a0;
    A(S(0.18), 0, 0.14, 0, 0, 0, 0, 1, 1, 0.95, fur);
    A(S(0.13), 0, 0.12, 0.08, 0, 0, 0, 1.05, 1, 0.75, face);
    A(S(0.075), 0, 0.07, 0.15, 0, 0, 0, 1.3, 0.85, 0.8, lighten(face, 0.2));
    for (const sx of [-1, 1]) { A(S(0.06), sx * 0.19, 0.15, 0, 0, 0, 0, 0.6, 1, 1, fur); A(S(0.04), sx * 0.2, 0.15, 0.01, 0, 0, 0, 0.5, 0.9, 0.9, face); eye(sx * 0.05, 0.16, 0.16, 0.026); A(S(0.01), sx * 0.018, 0.085, 0.21, 0, 0, 0, 1, 1, 1, 0x2a1a14, 'gloss'); }
    A(new THREE.TorusGeometry(0.035, 0.007, 6, 12, Math.PI), 0, 0.055, 0.2, Math.PI, 0, 0, 1, 1, 1, 0x3a1a14);
  }
  else if (type === 'perro') {
    const fur = p1, spot = darken(p1, 0.4);
    A(S(0.18), 0, 0.14, 0, 0, 0, 0, 1, 1, 0.95, fur);
    A(S(0.085), 0, 0.08, 0.15, 0, 0, 0, 1.1, 0.85, 1.1, lighten(fur, 0.35));
    A(S(0.035), 0, 0.11, 0.24, 0, 0, 0, 1.2, 0.9, 0.9, 0x1a1a1e, 'gloss');
    for (const sx of [-1, 1]) { A(S(0.07), sx * 0.17, 0.12, -0.02, 0, 0, sx * 0.35, 0.55, 1.5, 0.9, spot); eye(sx * 0.06, 0.17, 0.155, 0.028); }
    A(S(0.05), 0.07, 0.2, 0.1, 0, 0, 0, 1, 1, 0.5, spot);
    A(S(0.035), 0, 0.03, 0.2, 0.4, 0, 0, 0.9, 0.5, 1.1, 0xe8586a, 'gloss');
  }
  else if (type === 'alien') {
    const skin = lighten(p1, 0.15);
    A(S(0.19), 0, 0.17, 0, 0, 0, 0, 1, 1.15, 0.95, skin);
    for (const sx of [-1, 1]) { A(S(0.06), sx * 0.075, 0.16, 0.14, 0, 0, sx * 0.35, 1.0, 1.5, 0.55, 0x0a0a12, 'gloss'); A(S(0.012), sx * 0.085, 0.19, 0.172, 0, 0, 0, 1, 1, 1, 0xffffff, 'glow'); }
    for (const sx of [-1, 1]) { A(C(0.006, 0.006, 0.14, 6), sx * 0.06, 0.4, 0, 0, 0, sx * 0.3, 1, 1, 1, skin); A(S(0.025), sx * 0.08, 0.47, 0, 0, 0, 0, 1, 1, 1, ac, 'glow'); }
    A(new THREE.TorusGeometry(0.02, 0.004, 6, 12, Math.PI), 0, 0.06, 0.17, Math.PI, 0, 0, 1, 1, 1, darken(skin, 0.5));
    top = 0.42;
  }
  else if (type === 'conejo') {
    const fur = lighten(p1, 0.5);
    A(S(0.17), 0, 0.14, 0, 0, 0, 0, 1, 1, 0.95, fur);
    for (const sx of [-1, 1]) { A(S(0.05), sx * 0.06, 0.38, -0.02, 0, 0, sx * 0.15, 0.8, 3.0, 0.5, fur); A(S(0.03), sx * 0.06, 0.38, 0.005, 0, 0, sx * 0.15, 0.7, 2.6, 0.3, 0xffb0c8); eye(sx * 0.06, 0.16, 0.15, 0.027); }
    A(S(0.02), 0, 0.1, 0.17, 0, 0, 0, 1.2, 0.8, 0.8, 0xff7a9a, 'gloss');
    for (const sx of [-1, 1]) A(new THREE.BoxGeometry(0.022, 0.03, 0.01), sx * 0.012, 0.055, 0.16, 0, 0, 0, 1, 1, 1, 0xffffff, 'gloss');
    top = 0.52;
  }
  return { g: build(g), top };
}
/* cosas de la cara: van en el hueso de la cabeza, como los sombreros */
function makeFace(type, p1, p2, ac, hair) {
  const { A, S, C, K, build } = headKit(type === 'barba' || type === 'bigote' || type === 'mascara');
  const g = new THREE.Group();
  if (type === 'barba') {
    A(new THREE.SphereGeometry(0.105, 20, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.4), 0, 0.075, 0.03, 0, 0, 0, 1.03, 1.25, 1.02, hair);
    A(S(0.05), 0, -0.035, 0.085, 0.3, 0, 0, 1.2, 1.1, 0.8, hair);
    for (const sx of [-1, 1]) A(C(0.012, 0.016, 0.065, 8), sx * 0.03, 0.035, 0.118, 0, 0, sx * 1.25, 1, 1, 1, hair);
  }
  else if (type === 'bigote') { for (const sx of [-1, 1]) { A(C(0.008, 0.016, 0.06, 8), sx * 0.03, 0.033, 0.118, 0, 0, sx * 1.3, 1, 1, 1, hair); A(S(0.012), sx * 0.058, 0.025, 0.112, 0, 0, 0, 1, 1, 1, hair); } }
  else if (type === 'nariz') A(S(0.032), 0, 0.055, 0.13, 0, 0, 0, 1, 1, 1, 0xe8202a, 'gloss');
  else if (type === 'parche') { A(C(0.028, 0.028, 0.01, 16), -0.042, 0.078, 0.115, Math.PI / 2, 0, 0, 1, 1, 1, 0x141416); A(new THREE.TorusGeometry(0.117, 0.004, 4, 32), 0, 0.09, 0, Math.PI / 2 - 0.18, 0.2, 0, 1, 1.02, 1, 0x141416); }
  else if (type === 'mascara') { A(new THREE.SphereGeometry(0.119, 22, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.34), 0, 0.098, 0.004, 0, 0, 0, 1, 1, 1.04, p2); A(new THREE.SphereGeometry(0.121, 22, 10, 0, Math.PI * 2, 0, Math.PI * 0.32), 0, 0.098, 0, 0, 0, 0, 1, 1, 1.04, p2); A(new THREE.TorusGeometry(0.119, 0.008, 4, 30), 0, 0.124, 0, Math.PI / 2 - 0.08, 0, 0, 1, 1.04, 1, ac); }
  else if (type === 'antifaz') { A(new THREE.SphereGeometry(0.121, 22, 6, -Math.PI * 0.38, Math.PI * 0.76, Math.PI * 0.36, Math.PI * 0.12), 0, 0.098, 0.004, 0, 0, 0, 1, 1, 1.05, ac); for (const sx of [-1, 1]) A(C(0.016, 0.016, 0.01, 12), sx * 0.04, 0.083, 0.124, Math.PI / 2, 0, 0, 1, 1, 1, 0x101014, 'gloss'); A(K(0.012, 0.05, 6), -0.11, 0.08, -0.07, 0, 0, Math.PI / 2 + 0.3, 1, 1, 0.4, ac); }
  return build(g);
}
/* contexturas: escala de huesos (siempre uniforme, para no deformar las articulaciones) */
export const SILS = { fornido: 'Fornido', flaco: 'Flaco', petiso: 'Bajito', alto: 'Alto', panzon: 'Panzón', gigante: 'Gigante' };
const SIL_BONES = {
  fornido: { model: 1.03, Spine1: 1.13, Neck: 1 / 1.13 },
  flaco: { Spine1: 0.88, Neck: 1 / 0.88 * 1.04 },
  petiso: { model: 0.86, Neck: 1.16 },
  alto: { model: 1.1, Spine1: 0.94, Neck: 1 / 0.94 },
  panzon: { Spine: 1.2, Spine1: 1 / 1.2 * 1.05, Neck: 1 / 1.05 },
  gigante: { model: 1.13, Spine1: 1.12, Neck: 1 / 1.12 },
};
function applyLook(model, bones, pal, look, holo = false) {
  const S = SIL_BONES[look.sil];
  if (S) for (const [k, v] of Object.entries(S)) { if (k === 'model') model.scale.multiplyScalar(v); else { const b = model.getObjectByName('mixamorig' + k); if (b) b.scale.multiplyScalar(v); } }
  model.updateMatrixWorld(true);
  const p1 = pal.primary ?? 0x888888, p2 = pal.secondary ?? 0x333333, ac = pal.accent ?? 0xffd23f;
  const ws = new THREE.Vector3(); bones.head.getWorldScale(ws);
  let costume = null;
  if (look.full === 'banana') {
    /* Bananín: la cabeza del cuerpo desaparece y la banana tapa el torso; brazos y piernas siguen siendo los del esqueleto */
    const hipsB = model.getObjectByName('mixamorigHips'), sp = bones.spine || hipsB;
    bones.head.scale.multiplyScalar(0.001);
    const g = makeBanana(look.tier || 0);
    if (holo) g.traverse((o) => { if (o.isMesh) { o.material = M.holo; o.castShadow = o.receiveShadow = false; } });
    model.updateMatrixWorld(true);
    const hy = hipsB.getWorldPosition(new THREE.Vector3()).y;
    const local = sp.matrixWorld.clone().invert().multiply(new THREE.Matrix4().makeTranslation(0, hy - 0.02, 0.01));
    local.decompose(g.position, g.quaternion, g.scale);
    sp.add(g);
    return { g, top: 1.25, banana: true };
  }
  if (look.head) {
    costume = makeCostumeHead(look.head, p1, p2, ac);
    if (holo) costume.g.traverse((o) => { if (o.isMesh) { o.material = M.holo; o.castShadow = o.receiveShadow = false; } });
    /* la cabeza del cuerpo base se achica hasta desaparecer; el disfraz queda de tamaño real */
    bones.head.scale.multiplyScalar(0.001);
    costume.g.scale.setScalar(1 / (ws.y * 0.001));
    bones.head.add(costume.g);
  } else if (look.face && !holo) {
    const hair = look.hair ?? (pal.metal ? 0xb8bec6 : 0x4a3020), f = makeFace(look.face, p1, p2, ac, hair);
    f.scale.setScalar(1 / ws.y); bones.head.add(f);
  }
  return costume;
}

/* ---------- ropa de las skins: capas, alas, colas... pegadas a los huesos ---------- */
const FIT_BODY = { s: { back: 0.17, front: 0.16, hip: 0.19, w: 1.12 }, m: { back: 0.12, front: 0.12, hip: 0.15, w: 0.92 }, x: { back: 0.14, front: 0.13, hip: 0.16, w: 1 } };
let fitMat = null, fitMatDS = null, fitMatMT = null;
function makeOutfit(H, pal, bodyK) {
  if (!fitMat) {
    fitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.67, metalness: 0.07 });
    fitMatDS = new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide, roughness: 0.86,
      normalMap: T.fabric.nmap, normalScale: new THREE.Vector2(0.35, 0.35),
    });
    fitMatMT = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.3, metalness: 0.78 });
  }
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
    else if (f === 'mochila') {
      // Todas las piezas quedan en los dos lotes de la columna, incluso
      // las hebillas y los pespuntes. El ancho depende del rig animado.
      const y = sp.y - 0.057, z = sp.z - F.back - 0.084, w = F.w;
      const dye = (c, strength) => new THREE.Color(c).multiplyScalar(strength);
      const canvas = dye(p1, .53), dark = dye(p2, .37), web = 0x2c302c;
      const box = (x, h, d, width, height, depth, color, round = 0, angle = 0) => {
        const geo = round ? new RoundedBoxGeometry(width * w, height, depth, 1, round) : new THREE.BoxGeometry(width * w, height, depth);
        put(b.spine2, geo, mtx(sp.x + x * w, y + h, z + d, angle), color, !!round);
      };
      const seam = (points, radius, color) => {
        const path = new THREE.CatmullRomCurve3(points.map(([x, h, d]) => new THREE.Vector3(x * w, h, d)));
        put(b.spine2, new THREE.TubeGeometry(path, points.length * 2, radius, 5), mtx(sp.x, y, z), color);
      };
      box(0, 0, 0, .319, .423, .187, canvas, .057);
      box(0, -.164, -.002, .317, .107, .195, dark, .033);
      box(0, .144, -.013, .324, .14, .191, dark, .039);
      box(0, .105, -.092, .292, .079, .052, canvas, .017, -.15);
      box(0, -.07, -.105, .237, .167, .075, dye(p1, .72), .032);
      seam([[-.112,-.131,-.129],[-.113,-.039,-.129],[-.09,-.003,-.137],[0,.001,-.14],[.09,-.003,-.137],[.113,-.039,-.129],[.112,-.131,-.129]], .004, web);
      seam([[-.06,.2,.025],[-.042,.242,.021],[.042,.242,.021],[.06,.2,.025]], .008, web);
      box(0, -.048, -.143, .206, .012, .005, 0x1b1f21);
      box(.072, -.06, -.149, .012, .03, .006, 0xabaaa1, .002);
      box(.072, -.076, -.15, .009, .023, .006, ac);
      box(0, .108, -.121, .094, .043, .007, 0x302b25, .003);
      box(0, .108, -.125, .078, .029, .003, 0xae703e);
      box(0, .108, -.127, .047, .009, .002, ac);
      for (let i = -10; i <= 10; i++) {
        box(i * .0095, -.122, -.143, .005, .002, .002, 0xd5c6a6);
        box(i * .011, .078, -.122, .006, .002, .002, 0xcaba99);
      }
      for (const side of [-1, 1]) {
        const x = side * .103;
        box(side * .155, -.075, -.011, .06, .167, .123, dark, .024);
        box(side * .156, -.006, -.012, .063, .024, .13, web, .009);
        box(x, .143, -.113, .031, .137, .012, web, .004, -.16);
        box(x, .045, -.122, .027, .09, .013, web, .003);
        box(x, .067, -.133, .044, .053, .015, 0x181c20, .005);
        box(x, .066, -.141, .033, .029, .007, 0x646965, .003);
        box(x, .069, -.145, .023, .016, .002, 0x232624);
        box(x, .034, -.134, .024, .009, .006, ac);
        // Cinta continua desde el dorso, sobre el hombro, hasta el peto.
        const top = nk.y - y - .024, chest = sp.z - z + F.front;
        const strap = [[x,.163,.056],[x,top-.015,.126],[x,top,sp.z-z],[x,top-.055,chest-.012],[side*.118,.032,chest],[side*.123,-.081,chest-.025]];
        for (let i = 1; i < strap.length; i++) {
          const [a, h, d] = strap[i-1], [a2, h2, d2] = strap[i];
          box((a+a2)/2, (h+h2)/2, (d+d2)/2, .044, Math.hypot(h2-h,d2-d)+.012, .019, web, .006, Math.atan2(d2-d,h2-h));
        }
        box(side*.118, .047, chest+.009, .05, .033, .012, 0x74746b, .003);
      }
    }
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
    else if (f === 'armadura' || f === 'inflado' || f === 'chaleco' || f === 'tunica' || f === 'gabardina') {
      /* torso: un cilindro elíptico alrededor del pecho; abierto adelante en chaleco y gabardina */
      const tw = 0.178 * F.w, td = (F.front + F.back) / 2 + 0.012, cz = sp.z + (F.front - F.back) / 2, top = nk.y - 0.05, bot = hp.y + 0.06;
      const open = f === 'chaleco' || f === 'gabardina' ? 0.75 : 0, cyl = (rt, rb, h, seg = 22) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, !!open || f !== 'armadura', open / 2, Math.PI * 2 - open);
      const metal = new THREE.Color(0x9aa2ac).lerp(new THREE.Color(p1), 0.22).getHex(), col = f === 'armadura' ? new THREE.Color(0x737b86).lerp(new THREE.Color(p1), 0.16).getHex() : f === 'gabardina' ? p2 : p1;
      if (f === 'inflado') {
        /* campera inflada: gajos acolchados que se pisan entre sí, sin huecos */
        for (let i = 0; i < 5; i++) { const y = lerp(top + 0.01, bot, i / 4); put(i < 3 ? b.spine2 : b.spine, new THREE.TorusGeometry(td - 0.005, 0.05, 10, 28), mtx(sp.x, y, cz, Math.PI / 2, 0, 0, tw / td, 1, 1.45), i % 2 ? p1 : new THREE.Color(p1).multiplyScalar(0.86).getHex()); }
        put(b.spine2, new THREE.CylinderGeometry(td, td * 1.04, top - bot, 24, 1, true), mtx(sp.x, (top + bot) / 2, cz, 0, 0, 0, tw / td, 1, 1), new THREE.Color(p1).multiplyScalar(0.7).getHex(), true);
        put(b.spine2, new THREE.TorusGeometry(td * 0.62, 0.045, 8, 22), mtx(nk.x, nk.y - 0.03, nk.z + 0.01, Math.PI / 2 + 0.1, 0, 0, 1.1, 1, 1), p2);
        for (const [B, P, sx] of [[b.lArm, la, 1], [b.rArm, ra, -1]]) put(B, new THREE.SphereGeometry(0.1, 14, 10), mtx(P.x + sx * 0.06, P.y - 0.01, P.z, 0, 0, 0, 1.3, 1, 1), p1);
      } else {
        put(b.spine2, cyl(td, td * 1.04, top - (sp.y - 0.12), 22), mtx(sp.x, (top + sp.y - 0.12) / 2, cz, 0, 0, 0, tw / td, 1, 1), col, f === 'armadura' ? 'metal' : true);
        put(b.spine, cyl(td * 1.04, td * 1.08, sp.y - 0.12 - bot, 22), mtx(sp.x, (sp.y - 0.12 + bot) / 2, cz, 0, 0, 0, tw / td, 1, 1), col, f === 'armadura' ? 'metal' : true);
      }
      if (f === 'armadura') {
        put(b.spine2, new THREE.SphereGeometry(0.2, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(sp.x, sp.y - 0.01, cz + td * 0.62, Math.PI / 2, 0, 0, tw / 0.2 * 0.92, 0.6, 1.1), metal, 'metal');
        put(b.spine2, new THREE.TorusGeometry(td * 0.6, 0.03, 8, 22), mtx(nk.x, nk.y - 0.04, nk.z, Math.PI / 2, 0, 0, 1.15, 1, 1), ac, 'metal');
        for (const [B, P, sx] of [[b.lArm, la, 1], [b.rArm, ra, -1]]) for (let k = 0; k < 3; k++) put(B, new THREE.SphereGeometry(0.11 - k * 0.012, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mtx(P.x + sx * (0.02 + k * 0.045), P.y + 0.05 - k * 0.045, P.z, 0, 0, -sx * (0.45 + k * 0.2), 1.15, 0.7, 1.1), k ? metal : ac, 'metal');
        for (const sx of [-1, 1]) for (const fz of [1, -1]) put(hipsB, new THREE.BoxGeometry(0.15 * F.w, 0.17, 0.02), mtx(hp.x + sx * 0.09 * F.w, hp.y - 0.07, hp.z + fz * (F.hip + 0.03), fz * 0.12, 0, 0), sx > 0 ? metal : mixHex(metal, 0.9), 'metal');
        put(hipsB, new THREE.CylinderGeometry(F.hip + 0.03, F.hip + 0.04, 0.06, 20, 1, true), mtx(hp.x, hp.y + 0.03, hp.z, 0, 0, 0, F.w, 1, 0.9), ac, 'metal');
      }
      if (f === 'chaleco') { for (const sx of [-1, 1]) put(b.spine2, new THREE.BoxGeometry(0.06, 0.05, 0.012), mtx(sp.x + sx * 0.08 * F.w, sp.y - 0.13, cz + td + 0.004, 0, 0, 0), mixHex(p1, 0.8)); for (let i = 0; i < 3; i++) put(b.spine2, new THREE.SphereGeometry(0.011, 8, 6), mtx(sp.x + 0.05 * F.w, sp.y + 0.05 - i * 0.08, cz + td + 0.006), ac); }
      if (f === 'tunica' || f === 'gabardina') {
        const foot = Math.min(W(b.lFoot).y, W(b.rFoot).y), knee = W(b.lLeg).y, end = f === 'tunica' ? foot + 0.1 : knee - 0.12, len = bot + 0.02 - end;
        const skirt = new THREE.CylinderGeometry(F.hip * 1.08, F.hip * (f === 'tunica' ? 2.05 : 1.55), len, 24, 1, true, open / 2, Math.PI * 2 - open);
        put(hipsB, skirt, mtx(hp.x, bot + 0.02 - len / 2, hp.z + 0.005, 0, 0, 0, F.w, 1, 0.95), col, true);
        put(hipsB, new THREE.TorusGeometry(F.hip * 1.08, 0.022, 6, 24), mtx(hp.x, bot + 0.01, hp.z, Math.PI / 2, 0, 0, F.w, 0.95, 1), f === 'tunica' ? ac : mixHex(p2, 0.7));
        if (f === 'gabardina') for (const sx of [-1, 1]) put(b.spine2, new THREE.BoxGeometry(0.06, 0.2, 0.014), mtx(nk.x + sx * 0.07 * F.w, nk.y - 0.13, cz + td - 0.005, -0.15, 0, sx * 0.35), mixHex(p2, 0.75), true);
        else put(b.spine2, new THREE.TorusGeometry(td * 0.6, 0.018, 6, 20), mtx(nk.x, nk.y - 0.035, nk.z + 0.01, Math.PI / 2 + 0.12, 0, 0, 1.1, 1, 1), ac);
      }
    }
    else if (f === 'delantal' || f === 'overol') {
      const tw = 0.178 * F.w, cz = sp.z + F.front + 0.012, apron = f === 'delantal', col = apron ? 0xf4f2ea : p2, knee = W(b.lLeg).y;
      /* pechera curva que abraza el torso y falda que se abre sobre las piernas */
      const td = (F.front + F.back) / 2 + 0.02, tz = sp.z + (F.front - F.back) / 2, bh = sp.y + 0.1 - (hp.y + 0.04);
      put(b.spine2, new THREE.CylinderGeometry(td, td * 1.03, bh, 16, 1, true, -0.62, 1.24), mtx(sp.x, hp.y + 0.04 + bh / 2, tz, 0, 0, 0, tw / td * 0.98, 1, 1), col, true);
      for (const sx of [-1, 1]) put(b.spine2, new THREE.BoxGeometry(0.035, 0.32, 0.012), mtx(sp.x + sx * tw * 0.5, sp.y + 0.12, sp.z + (sx * 0.0), 0.0, 0, sx * 0.08, 1, 1, 1), col, true);
      if (apron) { const lh = hp.y + 0.06 - (knee - 0.04); put(hipsB, new THREE.CylinderGeometry(F.hip + 0.02, F.hip * 1.45, lh, 16, 1, true, -0.85, 1.7), mtx(hp.x, hp.y + 0.06 - lh / 2, hp.z, 0, 0, 0, F.w, 1, 1), col, true); put(hipsB, new THREE.BoxGeometry(0.12, 0.09, 0.014), mtx(hp.x, hp.y - 0.12, hp.z + F.hip * 1.18 + 0.02, -0.12, 0, 0), p1); put(hipsB, new THREE.TorusGeometry(F.hip + 0.02, 0.012, 5, 24), mtx(hp.x, hp.y + 0.06, hp.z, Math.PI / 2, 0, 0, F.w, 0.95, 1), p1); }
      else { put(hipsB, new THREE.CylinderGeometry(F.hip + 0.01, F.hip + 0.015, 0.09, 20, 1, true), mtx(hp.x, hp.y + 0.04, hp.z, 0, 0, 0, F.w, 1, 0.9), col, true); for (const sx of [-1, 1]) put(b.spine2, new THREE.SphereGeometry(0.016, 8, 6), mtx(sp.x + sx * tw * 0.5, sp.y + 0.02, cz + 0.004), ac); }
    }
    else if (f === 'gorguera') { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; put(b.spine2, new THREE.SphereGeometry(0.045, 8, 6), mtx(nk.x + Math.sin(a) * 0.13 * F.w, nk.y - 0.03, nk.z + Math.cos(a) * 0.12, 0, a, 0, 0.6, 1, 1), i % 2 ? 0xffffff : ac); } }
    else if (f === 'cola') { put(hipsB, new THREE.CylinderGeometry(0.03, 0.07, 0.42, 10), mtx(hp.x, hp.y - 0.1, hp.z - F.hip - 0.15, -1.0, 0, 0), p1); put(hipsB, new THREE.SphereGeometry(0.055, 10, 8), mtx(hp.x, hp.y - 0.02, hp.z - F.hip - 0.33), ac); }
  }
  for (const L of lists.values()) {
    const inv = H.BW(L.bone).invert();
    const geo = mergeColored(L.P.map(([g, m, c]) => [g, m.clone().premultiply(inv), c]));
    const mesh = new THREE.Mesh(geo, L.ds === 'metal' ? fitMatMT : L.ds ? fitMatDS : fitMat); mesh.castShadow = true; L.bone.add(mesh); out.push(mesh);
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
// El atlas de Vanguard comparte albedo y normales entre placas, hebillas y
// tejido. La muestra lineal original sigue disponible después del estampado.
function avatarSurface(body, visor, metal) {
  if (visor) return `
    float scuff = smoothstep(.008, .15, sampledDiffuseColor.g);
    diffuseColor.rgb += diffuse * vec3(.012, .047, .078) * (1.0 - scuff);
    roughnessFactor += scuff * .32;
  `;
  if (body === 's') return `
    vec3 base = sampledDiffuseColor.rgb;
    float plate = smoothstep(.09, .27, base.r);
    float buckle = smoothstep(.004, .022, base.b - base.r) * smoothstep(.025, .08, base.b);
    float canvas = 1.0 - max(plate, buckle);
    // Tornillos y hebillas de acero, esmalte gastado y tela verde o negra.
    float wear = 1.0 - smoothstep(.23, .61, base.r);
    roughnessFactor = mix(.89, ${metal ? '.23' : '.34'} + .17 * wear, plate);
    roughnessFactor = mix(roughnessFactor, .29, buckle);
    metalnessFactor = mix(plate * ${metal ? '.74' : '.16'}, .78, buckle);
    diffuseColor.rgb *= 1.0 + canvas * .48 + buckle * .78;
    diffuseColor.rgb *= 1.0 + plate * (base.r - .58) * .39;
  `;
  // Michelle: la piel y el pelo conservan sus tonos bajo las variantes de ropa.
  return `
    vec3 base = sampledDiffuseColor.rgb;
    float cloth = max(smoothstep(.10, .31, max(base.g, base.b)), smoothstep(.21, .42, base.r));
    diffuseColor.rgb = mix(base, diffuseColor.rgb, cloth);
    metalnessFactor *= cloth * ${metal ? '.82' : '.08'};
    roughnessFactor = mix(.50 + .22 * roughnessFactor, .59 + .32 * roughnessFactor, cloth);
  `;
}
function avatarMaterial(body, mat, pal) {
  const name = mat.name || '';
  const visor = /visor/i.test(name);
  const machine = body === 'x', joint = machine && /Joint/i.test(name);
  if (machine && pal.primary === undefined) return mat;
  let hex = 0xffffff;
  if (pal.primary === undefined) hex = pal.female ? 0xffffff : pal.tint ?? 0xffffff;
  else if (machine) hex = joint ? pal.secondary : pal.primary;
  else if (body === 's') hex = visor ? mixHex(pal.secondary, 0.8) : mixHex(pal.primary, 0.85);
  else hex = mixHex(pal.primary, 0.5);
  const pat = pal.pat && PAT_FN[pal.pat] && !/Joint|visor/i.test(name) ? pal.pat : '';
  const patCol = pat === 'degrade' ? pal.accent ?? 0xffffff : pal.secondary ?? 0x333333;
  const k = mat.uuid + ':' + hex + ':' + pat + ':' + (pat ? patCol : '') + ':' + (pal.metal ? pal.accent ?? 0xffffff : ''); let m = bodyMats.get(k);
  if (!m) {
    m = mat.clone(); if (body === 'x') m.color.setHex(hex); else m.color.multiply(new THREE.Color(hex));
    if (body === 'x') {
      // Pigmento con reflexión difusa incluso en colores muy saturados.
      m.color.lerp(new THREE.Color(0.16, 0.16, 0.16), 0.125).multiplyScalar(0.8);
      m.roughness = joint ? 0.68 : pal.metal ? 0.29 : 0.36;
      m.metalness = joint ? 0.23 : pal.metal ? 0.82 : 0.14;
    }
    /* todas las pieles pasan por el shader (luz de borde); machine y joint ya están arriba */
    {
      const glint = new THREE.Color(pal.accent ?? 0xffffff), pc = new THREE.Color(patCol), tex = !machine;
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
        if (m.map && !machine) fs = fs.replace('#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\n{\n' + avatarSurface(body, visor, pal.metal) + '\n}');
        if (machine) fs = fs.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ float along = dot(vPat, vec3(119.0,79.0,211.0));
  float thread = abs(sin(along + sin(vPat.y * 229.0) * 0.21));
  float localDetail = 1.0 - smoothstep(0.48, 2.5, fwidth(along));
  float breakUp = smoothstep(0.31, 0.92, sin(vPat.y*33.0 + vPat.z * 13.0) * sin(vPat.x*23.0));
  float grain = thread * breakUp * localDetail;
  diffuseColor.rgb *= ${joint ? '0.84 + grain * .23' : '0.91 + grain * .17'};
  roughnessFactor = clamp(roughnessFactor - grain * .17 + breakUp * .04, .19, .93); }`);
        if (pal.metal) fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat shine = pow(max(0.0, sin(vShY * 2.4 - uTime * 2.6)), 28.0);\ntotalEmissiveRadiance += uGlint * shine * 0.28;');
        /* luz de borde suave, como en los juegos de dibujo animado */
        fs = fs.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rimK = 1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += vec3(0.62, 0.78, 1.0) * pow(rimK, 3.0) * 0.55; }');
        sh.fragmentShader = fs;
      };
      m.customProgramCacheKey = () => 'avatar-' + body + '-' + pat + '-' + (pal.metal ? 'm' : '') + (joint ? '-joint' : visor ? '-visor' : '') + '-rim';
    }
    bodyMats.set(k, m);
  }
  return m;
}
/* invisibilidad: cambia todos los materiales del cuerpo por el holograma */
export function setHolo(H, on) {
  if (!H.real || H.holoOn === on) return; if (on && H.offOn) setOff(H, false); H.holoOn = on;
  H.model.traverse((o) => { if (o.isMesh) { if (on) { o.userData.mat0 = o.material; o.material = M.cloak; } else if (o.userData.mat0) o.material = o.userData.mat0; o.castShadow = !on; } });
  if (H.root.userData.rig) H.root.userData.rig.dead = true; /* desde acá la ropa da sombra como cualquier pieza */
  if (H.accG) H.accG.visible = !on;
  if (H.fit) for (const f of H.fit) f.visible = !on;
  if (H.rigid) for (const m of H.rigid) m.visible = !on;
}
/* disfraz: el personaje se convierte en un objeto del lugar */
const PROPS = ['mesa', 'silla', 'planta', 'lampara', 'sillon', 'heladera', 'tele', 'caja', 'barril', 'tacho', 'cono'];
export const PROP_NAMES = { mesa: 'una mesa', silla: 'una silla', planta: 'una planta', lampara: 'una lámpara', sillon: 'un sillón', heladera: 'una heladera', tele: 'una tele', caja: 'una caja', barril: 'un barril', tacho: 'un tacho', cono: 'un cono' };
const disguiseModels = new Map();
const disguiseFurniture = {
  mesa: (K) => FURN.table(K, 1.55, 0.9, 0, 0x8a6347),
  silla: (K) => FURN.chair(K, 0x815c3e),
  planta: (K) => FURN.plant(K, 1.24),
  lampara: (K) => FURN.lamp(K),
  sillon: (K) => FURN.armchair(K, 0x56657c),
  heladera: (K) => FURN.fridge(K),
  tele: (K) => FURN.tv(K, 1.45),
};
function makeDisguise(kind) {
  const B = {};
  for (const material of ['wood','concrete','paintFlat','plastic','chrome','glass','glassT','glow','leaves','art','carPaint','rubber']) {
    B[material] = new Batch(M[material], { cast: material !== 'glassT' && material !== 'glow' });
  }
  const K = new Kit(B, 0, 0, 0, 0);
  if (disguiseFurniture[kind]) disguiseFurniture[kind](K);
  else if (kind === 'caja') {
    for (let row = 0; row < 6; row++) {
      const y = 0.04 + row * 0.134, wood = row % 2 ? 0xaa8054 : 0x9d7246;
      for (const side of [-1,1]) {
        K.g(B.wood, BOXG, 0, y + .06, side*.458, .92, .126, .051, wood, .6);
        K.g(B.wood, BOXG, side*.458, y + .06, 0, .05, .126, .92, wood, .6);
      }
    }
    for (const side of [-1,1]) for (const z of [-.46,.46]) {
      K.g(B.wood, BOXG, side*.385, .445, z, .088, .866, .077, 0x805d3e, .6);
      for (const y of [.15,.43,.71]) K.g(B.paintFlat, BOXG, side*.385, y, z + Math.sign(z)*.039, .019,.019,.004, 0x555551);
    }
    for (let i=0;i<7;i++) K.g(B.wood, BOXG, 0, .855, (i-3)*.133, .94,.05,.126, 0xb18a5e, .6);
    K.bx(B.paintFlat, -.31,-.11,.33,.47,.484,.488,0xc7b384);
  } else if (kind === 'barril' || kind === 'tacho') {
    const drum = kind === 'barril', radius = drum ? .41 : .348, height = drum ? 1.1 : .95;
    K.g(B.carPaint, new THREE.CylinderGeometry(radius,radius*(drum?1:.87),height,24), 0,height*.5,0,1,1,1,drum?0x3d6472:0x68736c);
    for (const y of [height*.06,height*.29,height*.69,height*.93]) {
      K.g(B.paintFlat,new THREE.TorusGeometry(radius*(drum?1:.88+0.12*y/height),.017,6,24),0,y,0,1,1,1,0x4f5350,0,Math.PI/2);
    }
    K.g(B.paintFlat,new THREE.CylinderGeometry(radius*1.02,radius,0.062,24),0,height-.013,0,1,1,1,0x474c48);
    K.g(B.chrome,CYL,drum?0.18:0,height+.023,-.12,.034,.023,.034);
    if (!drum) for (const side of [-1,1]) K.g(B.paintFlat,new THREE.TorusGeometry(.073,.013,6,15,Math.PI),side*.34,.79,0,1,1,1,0x333937,0,Math.PI/2,side*Math.PI/2);
  } else {
    K.g(B.rubber,BOXG,0,.033,0,.59,.066,.59);
    K.g(B.carPaint,new THREE.CylinderGeometry(.046,.225,.72,24),0,.413,0,1,1,1,0xa85f3a);
    K.g(B.paintFlat,new THREE.CylinderGeometry(.093,.135,.161,24,1,true),0,.528,0,1,1,1,0xcfcbbf);
  }
  const model = new THREE.Group();
  for (const batch of Object.values(B)) batch.build(model);
  return model;
}
export function setProp(H, kind, spec = null) {
  const key = kind && spec ? kind + ':' + JSON.stringify(spec) : kind;
  if (H.propKind === key) return;
  H.propKind = key;
  if (H.prop) { H.root.remove(H.prop); H.prop = null; }
  H.body.visible = !kind;
  if (!kind) return;
  let template = disguiseModels.get(key);
  if (!template) {
    template = spec ? makeTouchDisguise(spec) : makeDisguise(kind);
    disguiseModels.set(key, template);
  }
  H.prop = template.clone();
  H.root.add(H.prop);
}
export const PROP_KINDS = PROPS;
/* Paracaídas de carga. Dos tamaños comparten el patrón de gajos y los
   tintes. El arnés viaja con la vela para retirarlo al tocar suelo. */
const chuteShapes = new Map(), chuteFabrics = new Map();
function chuteFabric(color) {
  if (chuteFabrics.has(color)) return chuteFabrics.get(color);
  // Atlas con un gajo teñido, otro crudo y una franja neutra para las cinchas.
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,256,256);
  for (const x of [0,120]) {
    ctx.fillStyle = x ? '#e9dec2' : '#' + color.toString(16).padStart(6,'0');
    ctx.fillRect(x,0,120,256);
    ctx.fillStyle = 'rgba(47,39,31,.28)';
    for (const h of [61,158,222]) ctx.fillRect(x,h,120,2);
    ctx.fillRect(x,0,120,7); ctx.fillRect(x,249,120,7);
    for (const side of [-1,1]) {
      const edge = x + (side<0 ? 120 : 0);
      ctx.fillStyle = 'rgba(47,39,31,.46)';
      ctx.fillRect(edge,0,side*4,256);
      ctx.beginPath(); ctx.moveTo(edge,212); ctx.lineTo(edge+side*17,256);
      ctx.lineTo(edge,256); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,215,.7)';
      for (let h=0;h<256;h+=4) ctx.fillRect(edge+side*2,h,side,2);
    }
  }
  const atlas = new THREE.CanvasTexture(cv);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = ANISO;
  const mat = M.fabricBalloon.clone();
  mat.map = mat.emissiveMap = atlas; mat.emissive.setHex(0x515151);
  mat.normalMap = T.fabric.nmap; mat.normalScale.set(.2,.2);
  chuteFabrics.set(color,mat);
  return mat;
}
function chuteShape(crate) {
  const radius = crate ? 1.66 : 2.17, rim = crate ? 3.25 : 5.18, rise = crate ? 1.17 : 1.62;
  const positions=[], colors=[], uv=[], indices=[], rig=[];
  // La ventilación central queda abierta. Cada costura termina en un suspente.
  for (let panel=0; panel<16; panel++) {
    const angle=(panel+.5)*Math.PI/8, raw=panel%4===3;
    for (let j=0;j<=7;j++) for (let i=0;i<=4;i++) {
      const t=j/7, u=i/4, a=angle+u*Math.PI/8;
      const belly=Math.sin(u*Math.PI)*t;
      const r=radius*(.112+.865*Math.sin(1.68*t)+.068*belly);
      const y=rim+rise*(Math.cos(t*Math.PI/2)+.088*belly);
      const k=positions.length/3;
      positions.push(Math.cos(a)*r,y,Math.sin(a)*r);
      const light=(.75+.25*Math.sin(u*Math.PI))*(.9+.1*Math.sin(t*Math.PI));
      colors.push(light,light,light);
      uv.push(((raw ? 120 : 0)+1+118*u)/256,1-t);
      if (j && i) indices.push(k-6,k-5,k,k-6,k,k-1);
    }
    const sx=Math.sign(Math.cos(angle)), sz=Math.sign(Math.sin(angle));
    const x=sx*(crate ? .263 : .353), z=sz*.353;
    const bottom=crate ? -.339 : -.005, top=crate ? .435 : .779;
    const anchor=new THREE.Vector3(x,top,z);
    const seam=new THREE.Vector3().fromArray(positions,positions.length-15);
    rig.push([new THREE.TubeGeometry(new THREE.LineCurve3(anchor,seam),1,.011,4),null,0xbca985]);
    if (panel%4) continue;
    // Dos eslingas pasan bajo la carga y suben a los cuatro cierres.
    if (sz>0) rig.push([BOXG,mtx(x,bottom,0,0,0,0,.069,.019,.728),0x413e34]);
    rig.push([BOXG,mtx(x,(bottom+top)/2,z,0,0,0,.069,top-bottom,.022),0x514a38]);
    rig.push([BOXG,mtx(x,top-.12,z,0,0,0,.084,.054,.036),0xac9265]);
    rig.push([BOXG,mtx(x,top-.12,z,0,0,0,.052,.023,.039),0x413b2f]);
    rig.push([new THREE.TorusGeometry(.034,.009,4,8),mtx(x,top,z),0x938979]);
  }
  const fabric=new THREE.BufferGeometry();
  fabric.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  fabric.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  fabric.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  fabric.setIndex(indices); fabric.computeVertexNormals();
  const harness=mergeColored(rig), tex=harness.attributes.uv;
  for (let i=0;i<tex.count;i++) tex.setXY(i,.968+.005*tex.getX(i),tex.getY(i));
  return mergeGeometries([fabric.toNonIndexed(),harness],false);
}
export function makeCargoChute(crate=false, color=0xe8463c) {
  if (!chuteShapes.has(crate)) chuteShapes.set(crate,chuteShape(crate));
  const chute=new THREE.Mesh(chuteShapes.get(crate),chuteFabric(color));
  chute.name='Paracaídas de carga'; chute.castShadow=true;
  return chute;
}
let gliderTemplate = null;
const gliderDyes = new Map();
const gripX = .308;
function gliderCloth(cells) {
  // Un solo patrón para todos los tintes. La cinta de las costillas y los
  // refuerzos de los anclajes quedan alineados con las celdas infladas.
  const cv = document.createElement('canvas'), w = cv.width = cells*48, h = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#f7f7f7'; ctx.fillRect(0,0,w,h);
  for (const side of [-1,1]) {
    ctx.save(); ctx.translate(w/2,0); ctx.scale(side,1);
    for (const [a,b,tone] of [[62,72,'#969897'],[81,117,'#565e64'],[134,300,'#41484a']]) {
      ctx.beginPath(); ctx.moveTo(w/2-a,0); ctx.lineTo(w/2-b,0);
      ctx.lineTo(w/2-b+96,h); ctx.lineTo(w/2-a+96,h); ctx.closePath();
      ctx.fillStyle=tone; ctx.fill();
    }
    ctx.restore();
  }
  ctx.fillStyle='#242a2b'; ctx.fillRect(0,h-7,w,7); ctx.fillRect(0,0,w,5);
  for (let i=0; i<=cells; i++) {
    const x = i*48;
    ctx.fillStyle='rgba(29,26,21,.38)'; ctx.fillRect(x-2,0,4,h);
    ctx.fillStyle='rgba(255,243,219,.62)';
    for (let y=0; y<h; y+=4) ctx.fillRect(x-1,y,1,2);
    if (i%2===0) for (const t of [.22,.78]) {
      ctx.fillStyle='#555651'; ctx.beginPath(); ctx.moveTo(x,h*(1-t)-8);
      ctx.lineTo(x-6,h*(1-t)+4); ctx.lineTo(x+6,h*(1-t)+4); ctx.fill();
    }
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = ANISO;
  return map;
}
function makeGlider(pal) {
  if (!gliderTemplate) {
    const cells=12, steps=cells*3, vertices=[], colors=[], uv=[], indices=[];
    // Perfil desde el borde de fuga por arriba y regreso por el intradós.
    // Las bocas del borde de ataque quedan a la sombra de ambos labios.
    const profile = [[0,0],[.22,.115],[.55,.196],[.78,.19],[.96,.144],[1,.098],
      [.975,.078],[.975,.011],[1,-.008],[.93,-.023],[.78,-.016],[.55,-.014],[.22,-.01],[0,0]];
    const point = (u,t,height,bulge=0) => {
      const s=2*u-1, q=s*s, chord=1.77*(1-.38*q);
      return new THREE.Vector3(2.23*s,1.01-.57*q + .082*t + (height+bulge)*(1-.46*q),
        (t-.5)*chord - .54*q);
    };
    const row=steps+1;
    for (let j=0; j<profile.length; j++) for (let i=0; i<=steps; i++) {
      const [t,height]=profile[j], swell=i%3 ? 1 : 0, intake=j===6 || j===7;
      const ripple = swell*(j<=5 ? .046 : -.036) * Math.sin(Math.PI*t*.87);
      const p=point(i/steps,t,height,ripple);
      p.z += swell * (.032*(1-t)+.008*t);
      vertices.push(p.x,p.y,p.z); uv.push(i/steps,t);
      const a = intake ? .055 : (swell ? 1 : .73) * (j>7 ? .89 : 1);
      colors.push(a,a,a);
      const k=j*row+i;
      if (j && i) indices.push(k-row-1,k-1,k,k-row-1,k,k-row);
    }
    for (const end of [0,steps]) for (let j=0; j<6; j++) {
      const a=j*row+end, b=(13-j)*row+end;
      if (j) indices.push(a,b,b-row);
      indices.push(a,b-row,a+row);
    }
    const canopy = new THREE.BufferGeometry();
    canopy.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    canopy.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    canopy.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    canopy.setIndex(indices); canopy.computeVertexNormals();
    const cloth=M.fabricBalloon.clone();
    cloth.map=cloth.emissiveMap=gliderCloth(cells);
    cloth.normalMap=T.fabric.nmap; cloth.normalScale.set(.22,.22);
    const fabric = new THREE.Mesh(canopy,cloth);
    fabric.castShadow=true; fabric.name='Vela';
    const details=[], dark=0x252c2e, steel=0xb5b9b6, amber=0xd48d36;
    const line=(a,b,r,c)=>details.push([new THREE.TubeGeometry(new THREE.LineCurve3(a,b),1,r,4),null,c]);
    for (const side of [-1,1]) {
      const x=side*gripX;
      const hub = new THREE.Vector3(x,.168,0);
      // Suspentes bifurcados sobre la cinta, con la carga en el arnés
      // detrás del hombro. Los mandos cuelgan de la misma hebilla.
      for (const t of [.22,.78]) {
        const fork = new THREE.Vector3(side*.46,.302,(t-.5)*.24);
        line(hub,fork,.011,dark);
        for (let i=0; i<=6; i+=2)
          line(fork,point(.5+side*i/cells,t,t===.22 ? -.01 : -.016),.006,t===.22 ? 0x443728 : 0x55595b);
      }
      const strap = new THREE.Vector3(x,.01,-.106);
      line(hub,strap,.018,dark);
      line(strap,new THREE.Vector3(side*.085,-.61,-.184),.022,dark);
      line(hub,new THREE.Vector3(x,0,.098),.011,amber);
      details.push([new THREE.CylinderGeometry(.022,.022,.223,10),mtx(x,0,0,Math.PI/2),dark]);
      for (const z of [-.096,.096]) details.push([new THREE.CylinderGeometry(.029,.029,.021,10),mtx(x,0,z,Math.PI/2),amber]);
      details.push([new THREE.TorusGeometry(.027,.007,5,10),mtx(x,.168,0,0,Math.PI/2),steel]);
      details.push([BOXG,mtx(x,.163,0,0,0,0,.029,.023,.048),steel]);
    }
    const rig = new THREE.Mesh(mergeColored(details), M.paintFlat);
    rig.name='Suspentes y mandos'; rig.castShadow=true;
    gliderTemplate = new THREE.Group(); gliderTemplate.add(fabric,rig);
  }
  const color = pal.glider ?? 0x9e704a;
  let material = gliderDyes.get(color);
  if (!material) {
    material = gliderTemplate.children[0].material.clone();
    material.color.setHex(color).lerp(new THREE.Color(0xc2b5a1),.105);
    material.emissive.copy(material.color).multiplyScalar(.16);
    gliderDyes.set(color,material);
  }
  const glider = gliderTemplate.clone();
  glider.children[0].material=material;
  glider.position.set(0,2,.063); glider.visible=false;
  return glider;
}
/* ---------- ropa y accesorios fijos: pocas piezas para la placa de video ----------
   Cada prenda, sombrero o cabeza de disfraz va pegada a un hueso y nunca se mueve respecto de él.
   Se juntan en una sola geometría que sigue a esos huesos con peso 1 (huesos rígidos): se ven y se
   mueven exactamente igual. Para la imagen se dibuja una pieza por material; para la sombra y el AO,
   que no miran el color, alcanza con una sola pieza (comparten los mismos datos, no ocupan memoria extra). */
const _objOBR = THREE.Object3D.prototype.onBeforeRender, _matOBC = THREE.Material.prototype.onBeforeCompile;
const RISKY_SH = /\bposition\b|\btransformed\b|objectNormal|\buv\b|vUv|modelMatrix|modelViewMatrix/;
const SH_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const depthOnlyMats = new Map(), NO_GEO = new THREE.BufferGeometry();
function depthOnlyMat(side) { let m = depthOnlyMats.get(side); if (!m) depthOnlyMats.set(side, (m = new THREE.MeshBasicMaterial({ color: 0xffffff, shadowSide: side }))); return m; }
function mergeRigidParts(model, skeleton, h) {
  if (!skeleton || skeleton.bones.length > 256) return null;
  model.updateMatrixWorld(true);
  const boneIdx = new Map(skeleton.bones.map((b, i) => [b, i])), sets = new Map();
  model.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return;
    const m = o.material, g = o.geometry;
    if (!m || Array.isArray(m) || m.transparent || m.blending !== THREE.NormalBlending || m.isShaderMaterial || !m.visible || m.wireframe) return;
    if (m.alphaTest > 0 || m.alphaToCoverage || m.displacementMap || (m.clippingPlanes && m.clippingPlanes.length)) return;
    if (m.onBeforeCompile !== _matOBC && RISKY_SH.test(String(m.onBeforeCompile))) return;
    if (!g || g.groups.length || Object.keys(g.morphAttributes).length || !g.attributes.position || !g.attributes.normal) return;
    if (Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute) || (g.index && g.index.isInterleavedBufferAttribute)) return;
    if (o.onBeforeRender !== _objOBR || o.children.length || o.layers.mask !== 1 || o.userData.depthOnly) return;
    let p = o, bone = null;
    while (p && p !== model) { if (!p.visible) return; if (p.isBone && boneIdx.has(p)) { bone = p; break; } p = p.parent; }
    if (!bone) return;
    const sig = Object.keys(g.attributes).sort().map((k) => { const a = g.attributes[k]; return k + a.itemSize + (a.normalized ? 'n' : '') + a.array.constructor.name; }).join(',');
    let S = sets.get(sig);
    if (!S) sets.set(sig, (S = []));
    const side = m.shadowSide ?? SH_SIDE[m.side];
    S.push({ o, bone, m, cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, side, key: (o.castShadow ? 0 : 1) + '|' + side + '|' + m.id + '|' + (o.receiveShadow ? 1 : 0) + '|' + o.renderOrder });
  });
  const rig = { main: [], mainCast: [], shadow: [], ao: [], dead: false };
  const rel = new THREE.Matrix4(), inv = new THREE.Matrix4(), small = skeleton.bones.length <= 255;
  for (const S of sets.values()) {
    if (S.length < 2) continue; /* una sola pieza: no se gana nada */
    S.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    const geos = [];
    for (const it of S) {
      const g = it.o.geometry.clone();
      if (!g.index) { const n = g.attributes.position.count, ix = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new THREE.BufferAttribute(ix, 1)); }
      const bi = boneIdx.get(it.bone);
      g.applyMatrix4(rel.copy(it.bone.matrixWorld).invert().multiply(it.o.matrixWorld)); /* en coordenadas del hueso */
      g.applyMatrix4(inv.copy(skeleton.boneInverses[bi]).invert()); /* para el esqueleto que comparte con el cuerpo */
      const n = g.attributes.position.count, si = small ? new Uint8Array(n * 4) : new Uint16Array(n * 4), sw = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 255; }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
      it.count = g.index.count;
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const sphere = new THREE.Sphere(new THREE.Vector3(0, h * 0.52, 0), h * 1.1);
    const part = (start, count, mat, name) => {
      const g = new THREE.BufferGeometry();
      for (const k in merged.attributes) g.setAttribute(k, merged.attributes[k]);
      g.setIndex(merged.index); g.setDrawRange(start, count);
      const sm = new THREE.SkinnedMesh(g, mat);
      sm.name = name; model.add(sm); sm.bind(skeleton, new THREE.Matrix4()); sm.updateMatrixWorld(true);
      sm.boundingSphere = sphere.clone().applyMatrix4(inv.copy(sm.matrixWorld).invert());
      return sm;
    };
    /* una pieza por material para la imagen */
    let at = 0, runStart = 0;
    for (let i = 0; i < S.length; i++) {
      const it = S[i];
      if (i === S.length - 1 || S[i + 1].key !== it.key) {
        const end = at + it.count, sm = part(runStart, end - runStart, it.m, 'accesorios');
        sm.castShadow = it.cast; sm.receiveShadow = it.recv; sm.renderOrder = it.ro;
        rig.main.push(sm); if (it.cast) rig.mainCast.push(sm);
        runStart = end;
      }
      at += it.count;
    }
    /* una sola para el AO (todas las piezas) y una por cara de sombra (las que dan sombra, que quedan juntas al principio) */
    const ao = part(0, at, depthOnlyMat(THREE.FrontSide), 'accesorios-ao');
    ao.visible = false; ao.castShadow = false; ao.userData.depthOnly = true; rig.ao.push(ao);
    at = 0; runStart = 0;
    for (let i = 0; i < S.length; i++) {
      const it = S[i];
      if (it.cast && (i === S.length - 1 || !S[i + 1].cast || S[i + 1].side !== it.side)) {
        const end = at + it.count, sp = part(runStart, end - runStart, depthOnlyMat(it.side), 'accesorios-sombra');
        sp.visible = false; sp.castShadow = true; sp.userData.depthOnly = true; rig.shadow.push(sp);
        runStart = end;
      }
      at += it.count;
      if (!it.cast) break;
    }
    rig.geo = rig.geo || []; rig.geo.push(merged);
    /* las piezas sueltas ya no se dibujan: se sacan y sueltan sus datos (la copia unida los tiene) */
    for (const it of S) { it.o.parent.remove(it.o); it.o.geometry = NO_GEO; }
  }
  return rig.main.length ? rig : null;
}
/* sombra y AO de los personajes: cambia la ropa por su pieza única mientras se dibuja esa pasada */
const _rigShown = [], _rigHidden = [];
function rigSwap(list, pass) {
  if (!list) return;
  for (let i = 0; i < list.length; i++) {
    const R = list[i].userData && list[i].userData.rig;
    if (!R || R.dead) continue;
    const H = R.H;
    if (H.holoOn || H.offOn || H.altOn || !list[i].visible || !H.model.visible) continue;
    const hide = pass === 'ao' ? R.main : R.mainCast, show = pass === 'ao' ? R.ao : R.shadow;
    for (const m of hide) if (m.visible) { m.visible = false; _rigHidden.push(m); }
    for (const m of show) { m.visible = true; _rigShown.push(m); }
  }
}
function rigRestore() {
  for (const m of _rigHidden) m.visible = true;
  for (const m of _rigShown) m.visible = false;
  _rigHidden.length = 0; _rigShown.length = 0;
}
export function makeHumanoid(pal, holo = false) {
  if (!HUM.ready) return makeMannequin(pal, holo);
  const bodyK = pal.body || (pal.female ? 'm' : 's');
  const src = bodyK === 'm' ? HUM.m : bodyK === 'x' ? HUM.x : HUM.s;
  const model = SU.clone(src.scene), skins = [];
  /* el robot (Xbot) ya mira hacia +z; los otros dos vienen al revés */
  model.rotation.y = bodyK === 'x' ? 0 : Math.PI;
  // Las mallas de algunos rigs están en centímetros. La esfera cruda se
  // reducía a 2 cm en los pies y descartaba el cuerpo al mirar la mochila.
  // Transformar una envolvente de pose del personaje al espacio de cada
  // malla una vez, antes de incorporar el modelo a la escena.
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = holo ? M.holo : avatarMaterial(bodyK, o.material, pal);
    o.castShadow = o.receiveShadow = !holo;
    o.frustumCulled = true;
    if (o.isSkinnedMesh) {
      skins.push({ mesh: o, full: o.geometry });
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, src.h * .52, 0), src.h * .85);
      o.boundingSphere.applyMatrix4(o.matrixWorld.clone().invert());
    }
  });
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
  glider.position.y = bodyK==='m' ? 1.673 : bodyK==='s' ? 1.879 : 1.905;
  const blob = new THREE.Mesh(BLOB_G, blobMat()); blob.position.y = 0.035; blob.renderOrder = 1; blob.visible = !holo; root.add(blob);
  let acc = null, fit = null;
  /* contextura y disfraz de cabeza (antes de la ropa: la ropa se acomoda sola a los huesos) */
  const costume = pal.look && bones.head ? applyLook(model, bones, pal, pal.look, holo) : null;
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
  if (pal.acc && costume && !holo) {
    /* sobre el disfraz solo van sombreros y coronas, más grandes */
    if (HAT_OK.has(pal.acc)) { acc = makeAccessory(pal.acc, pal.accent ?? 0xffd23f, pal.secondary ?? 0x2a2d31); acc.scale.setScalar(1.6); acc.position.y = costume.top - 0.315; costume.g.add(acc); }
  } else if (pal.acc && bones.head && !holo) {
    model.updateMatrixWorld(true);
    const ws = new THREE.Vector3(); bones.head.getWorldScale(ws);
    acc = makeAccessory(pal.acc, pal.accent ?? 0xffd23f, pal.secondary ?? 0x2a2d31);
    acc.scale.setScalar(1 / ws.y);
    // El casco base del explorador y el pelo de la exploradora ocupan
    // más volumen que la cabeza lisa del robot en el hueso de Mixamo.
    if (pal.acc === 'gorra' || pal.acc === 'sombrero') {
      const expansion = bodyK==='s' ? 1.15 : bodyK==='m' ? 1.074 : 1;
      acc.scale.x *= expansion;
      acc.scale.z *= expansion;
      acc.position.y = (bodyK==='s' ? .047 : bodyK==='m' ? .029 : 0) / ws.y;
    }
    bones.head.add(acc);
  }
  root.userData.shadowR = 3.2; root.userData.shadowY = 1.1; /* esfera para descartar su sombra cuando no se ve */
  const rig = !holo && !pal.rainbow && rigidOn ? mergeRigidParts(model, skins[0] && skins[0].mesh.skeleton, src.h) : null;
  const rigid = rig ? rig.main : null;
  const H = { real: true, root, body, bodyK, model, skins, mixer, acts, bones, gun, gunMount, tool, glider, accG: acc, fit, rigid, auraM: Hp.auraM || null, orbG: Hp.orbG || null, blob, gunKey: '', k: src.h / 1.83, held: null, deadT: 0 };
  if (rig) { rig.H = H; root.userData.rig = rig; }
  return H;
}
/* al terminar la partida: liberar lo que es propio de cada personaje (ropa, disfraz, accesorios, esqueleto);
   la malla del cuerpo, el ala delta y los objetos en mano son compartidos y se quedan */
export function disposeHumanoid(H) {
  if (!H || !H.root) return;
  if (H.mixer && H.model) { H.mixer.stopAllAction(); H.mixer.uncacheRoot(H.model); }
  const keep = new Set([H.gun, H.tool, H.blob]);
  if (H.glider) H.glider.traverse((o) => keep.add(o));
  H.root.traverse((o) => {
    if (keep.has(o)) return;
    if (o.isSkinnedMesh) { if (o.skeleton) o.skeleton.dispose(); return; }
    if (o.isMesh && o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
  });
  const R = H.root.userData.rig; /* la ropa unida es propia de cada personaje */
  if (R) { for (const m of [...R.main, ...R.ao, ...R.shadow]) m.geometry.dispose(); for (const g of R.geo || []) g.dispose(); R.geo = null; H.root.userData.rig = null; }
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
  if (tk && H.toolKey !== tk) { H.tool.geometry = itemGeo(item && item.kind === 'g' ? item : { kind: 'p', pick: H.pick }); H.toolKey = tk; glassOn(H.tool, item && item.kind === 'g' ? item.type : ''); }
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
// La linterna se apoya sobre la palma. Los dedos rodean el cilindro
// en el espacio del objeto para conservar el agarre al inclinar la luz.
function gripLight(H, mount) {
  const hand = H.bones.rHand;
  if (!H.lightGrip) {
    H.lightGrip = ['Index','Middle','Ring','Pinky','Thumb'].map(name =>
      [1,2,3,4].map(i => hand.getObjectByName('mixamorigRightHand' + name + i)));
    H.lightRest = [hand, ...H.lightGrip.flat()].filter(Boolean).map(b => [b, b.quaternion.clone()]);
  }
  const fingers = H.lightGrip;
  if (!fingers.every(chain => chain.every(Boolean))) return;
  for (const [bone, q] of H.lightRest) q.copy(bone.quaternion);
  H.lightPose = true;
  const point = (x,y,z) => L2W(mount, x, y, z);
  const middle = fingers[1][0];
  aimBone(hand, middle, point(-.035, -.018, .013));
  const axis = middle.getWorldPosition(_p1).sub(hand.getWorldPosition(_p2)).normalize().clone();
  const lateral = fingers[0][0].getWorldPosition(_p1).sub(fingers[3][0].getWorldPosition(_p2)).projectOnPlane(axis).normalize();
  const forward = mount.getWorldDirection(_p3).projectOnPlane(axis).normalize();
  const twist = Math.atan2(axis.dot(_ax.crossVectors(lateral, forward)), lateral.dot(forward));
  bendAround(hand, axis, twist);
  fingers.forEach(([a,b,c,d], i) => {
    if (i === 4) {
      aimBone(a,b,point(.004,.029,.037));
      aimBone(b,c,point(.027,.009,.053));
      aimBone(c,d,point(.034,-.017,.058));
    } else {
      const z = .041 - i*.022;
      aimBone(a,b,point(-.019,-.046,z));
      aimBone(b,c,point(.013,-.049,z));
      aimBone(c,d,point(.032,-.024,z));
    }
  });
}
function gripGlider(H,side,close) {
  const b=H.bones, hand=side>0 ? b.lHand : b.rHand;
  const target=(x,y,z)=>L2W(H.glider,side*(gripX+x),y,z);
  const palm = H.bodyK==='s' ? .116 : H.bodyK==='m' ? .05 : .069;
  ik(hand.parent.parent,hand.parent,hand,target(.028,-palm,0),L2W(H.root,side*.98,1.53,-.25));
  if (!close) return;
  // Los dedos se cierran sobre el mando, no sobre el extremo de la cinta.
  if (!H.gliderHands) {
    H.gliderHands = [b.lHand,b.rHand].map(h=>['Index','Middle','Ring','Pinky'].map(name=>
      [1,2,3,4].map(i=>h.getObjectByName(h.name+name+i))));
    H.gliderRest=[b.lHand,b.rHand,...H.gliderHands.flat(2)].filter(Boolean).map(o=>[o,o.quaternion.clone()]);
  }
  const fingers=H.gliderHands[side>0 ? 0 : 1];
  if (!fingers.every(chain=>chain.every(Boolean))) return;
  if (side>0) for (const [o,q] of H.gliderRest) q.copy(o.quaternion);
  H.gliderPose=true;
  aimBone(hand,fingers[1][0],target(.026,.025,0));
  const axis=fingers[1][0].getWorldPosition(_p1).sub(hand.getWorldPosition(_p2)).normalize().clone();
  const lateral=fingers[0][0].getWorldPosition(_p1).sub(fingers[3][0].getWorldPosition(_p2)).projectOnPlane(axis).normalize();
  const forward=H.glider.getWorldDirection(_p3).projectOnPlane(axis).normalize();
  bendAround(hand,axis,Math.atan2(axis.dot(_ax.crossVectors(lateral,forward)),lateral.dot(forward)));
  fingers.forEach(([a,b,c,d],i)=>{
    const z=(1-i)*.023;
    aimBone(a,b,target(-.006,.037,z));
    aimBone(b,c,target(-.034,.018,z));
    aimBone(c,d,target(-.028,-.018,z));
  });
}
export function poseHumanoid(H, s) {
  if (!H.real) return poseMannequin(H, s);
  if (H.gliderPose) {
    for (const [o,q] of H.gliderRest) o.quaternion.copy(q);
    H.gliderPose=false;
  }
  if (H.lightPose) {
    for (const [bone, q] of H.lightRest) bone.quaternion.copy(q);
    H.lightPose = false;
  }
  const dt = s.dt || 1 / 60, sp = s.speed, k = H.k;
  let wI = 1 - smooth(0.4, 1.8, sp), wR = smooth(3.8, 7, sp), wW = Math.max(0, 1 - wI - wR);
  const special = s.state !== 'ground' || s.dead > 0 || s.swim;
  const riding = s.hover && !special && !s.emote;
  if (special || riding) { wI = 1; wW = 0; wR = 0; }
  /* salto: se mezcla suave hacia una pose en el aire (rodillas arriba, brazos abiertos) */
  const airT = s.air && !special && !s.emote && !riding ? 1 : 0;
  H.airK = (H.airK || 0) + (airT - (H.airK || 0)) * Math.min(1, dt * (airT ? 12 : 9));
  if (H.airK < 0.005) H.airK = 0;
  const aK = riding ? 0 : H.airK;
  if (aK > 0) { wI = wI * (1 - aK) + aK; wW *= 1 - aK; wR *= 1 - aK; }
  H.acts.idle.setEffectiveWeight(wI); H.acts.walk.setEffectiveWeight(wW); H.acts.run.setEffectiveWeight(wR);
  H.acts.walk.timeScale = clamp(sp / 1.7, 0.6, 1.7); H.acts.run.timeScale = clamp(sp / 6.4, 0.7, 1.4);
  if (s.dead > 0) { H.deadT += dt; if (H.deadT > 1.2) return; } else H.deadT = 0;
  if (H.orbG) { H.orbG.rotation.y += dt * 1.8; H.orbG.position.y = (1.15 + Math.sin((s.t || 0) * 1.7) * 0.06) * H.k; }
  H.model.visible = s.dist === undefined || s.dist < 380;
  if (!H.model.visible) return;
  if (s.bot) {
    /* cada malla pasa a una versión más liviana recién cuando la diferencia es menor a 0,2 píxeles */
    const d = s.dist;
    for (const sk of H.skins) {
      let g = sk.full;
      if (Q === QUALITY.baja) { const far = distantSkins.get(sk.full); sk.lod = far && d > (sk.lod === 3 ? 42 : 50) ? 3 : 0; if (sk.lod) g = far; }
      else { const L = skinLods.get(sk.full); if (L) { const h = sk.lod || 0; sk.lod = d > L.d2 * (h === 2 ? 0.94 : 1) ? 2 : d > L.d1 * (h >= 1 ? 0.94 : 1) ? 1 : 0; g = sk.lod === 2 ? L.l2 : sk.lod === 1 ? L.l1 : sk.full; } else sk.lod = 0; }
      if (sk.mesh.geometry !== g) sk.mesh.geometry = g;
    }
  }
  if (!s.near) { H.acc = (H.acc || 0) + dt; if (H.acc < 0.1) return; H.mixer.update(H.acc); H.acc = 0; } else H.mixer.update(dt);
  H.body.rotation.set(0, 0, 0); H.body.position.set(0, 0, 0);
  if (s.state === 'fall') { H.body.rotation.x = 1.25; H.body.position.y = 0.75; }
  else if (s.swim) { H.body.rotation.x = 1.35; H.body.position.set(0, 0.45, -0.85); }
  else if (s.dead > 0) { H.body.rotation.x = -s.dead * 1.52; H.body.position.y = s.dead * 0.05; }
  const emo = s.emote && s.state === 'ground' && !s.swim && !(s.dead > 0) ? s.emote : null;
  if (emo) emoteBody(H.body, emo.id, emo.age);
  if (riding) H.body.position.y = H.bodyK === 'm' ? -.195 : -.07;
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
    H.glider.rotation.set(.035*Math.sin(t*1.8),0,.046*Math.sin(t*1.4));
    gripGlider(H,1,s.dist<12);
    gripGlider(H,-1,s.dist<12);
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
  if (riding) {
    // Mantener las suelas paralelas a la tabla mientras se flexionan las rodillas.
    const ankle = H.bodyK === 's' ? .133 : H.bodyK === 'm' ? .048 : .088;
    const plant = (up, leg, foot, side) => {
      const orientation = foot.getWorldQuaternion(new THREE.Quaternion());
      ik(up,leg,foot,L2W(R,side*.055,ankle,side*.225),L2W(R,side*.31,.6,1));
      foot.quaternion.copy(foot.parent.getWorldQuaternion(_qc).invert().multiply(orientation));
    };
    plant(b.lUp,b.lLeg,b.lFoot,1);
    plant(b.rUp,b.rLeg,b.rFoot,-1);
  }
  if (s.balloons && !riding) {
    // El arnés carga el peso y deja libres las manos para otros objetos.
    const swing=.085*Math.sin(t*2.7);
    ik(b.lUp,b.lLeg,b.lFoot,L2W(R,.17,.17+swing,-.1),L2W(R,.28,.58,.77));
    ik(b.rUp,b.rLeg,b.rFoot,L2W(R,-.16,.205-swing,-.17),L2W(R,-.24,.58,.8));
    if (H.held?.type==='globos') H.tool.visible=false;
    if (!showGun && !H.tool.visible && !s.using && !s.umbrella) {
      ik(b.lArm,b.lFore,b.lHand,L2W(R,.355,1.08*k,.235),L2W(R,.81,1.05,-.31));
      ik(b.rArm,b.rFore,b.rHand,L2W(R,-.395,.99*k,.15),L2W(R,-.83,1.04,-.23));
    }
  }
  if (s.umbrella && !showGun && !s.using) {
    // La mano izquierda sostiene el mango y deja libre la herramienta derecha.
    const {x,y,z} = s.umbrella, grip = y - .49;
    ik(b.lArm,b.lFore,b.lHand,L2W(R,x+.036,grip-.03,z-.067),L2W(R,.95,1.15,.04));
    const knuckle = b.lHand.getObjectByName('mixamorigLeftHandMiddle1');
    if (knuckle) aimBone(b.lHand,knuckle,L2W(R,x,grip,z+.03));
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
    if (it.type === 'linterna') {
      ik(b.rArm, b.rFore, b.rHand, L2W(gm,-.042,.062,-.027), L2W(R,-.55,.9,-.12));
      gripLight(H, gm);
      return;
    }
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
    if (H.held?.type==='globos') H.tool.quaternion.identity();
    else H.tool.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dl);
  }
}

/* ---------- armas y objetos ---------- */
const geoCache = new Map();
const RAR_HEX = [0xb4bac1, 0x55cc5f, 0x3f97f0, 0xbb66f5, 0xf9ab2a, 0x8fe3ff, 0xff2b4e, 0xff5cf0];
/* distancia de la mano de apoyo sobre el arma (menos de 0.2 = se sostiene con una mano) */
const HOLD = { pistol: 0.1, chispa: 0.1, rayos: 0.1, rayo: 0.1, smg: 0.38, sniper: 0.5, silenciado: 0.5, misil: 0.3, cohetes: 0.3, minigun: 0.18 + 0.12, ondas: 0.25, garfio: 0.24, granadas: 0.4, trabuco: 0.42,
  hielo: 0.2, vallas: 0.3, portal: 0.22, soplador: 0.44, burbujas: 0.1, aspiradora: 0.1, linterna: 0.1, teletransporte: 0.1, lunar: 0.26, ...NUEVOS_HOLD };
const GLW = (hex, k = 2.2) => { const c = new THREE.Color(hex); return new THREE.Color(2 + c.r * k, 2 + c.g * k, 2 + c.b * k); };
const RAINBOW = [0xff3b3b, 0xff9a1f, 0xffe23a, 0x3dff6e, 0x34c6ff, 0x7a5cff, 0xff4fd8];
export function itemGeo(item) {
  // Los gadgets se distinguen por modelo, no por el halo de rareza del botín.
  const key = item.kind === 'g' ? 'g:' + item.type + ':' + (item.fabric ?? '') :
    item.kind + (item.type || '') + (item.rar ?? '') + (item.pick ? 'p:' + item.pick.id : '');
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
  } else if (item.kind === 'g' || item.kind === 'coin' || item.kind === 'orb' || item.kind === 'caja') {
    const type = item.kind === 'g' ? item.type : item.kind;
    if (!detailedEquipment(type, P, item.fabric)) gadgetGeo(type, P, B, C);
  } else if (item.kind === 'c') {
    const t = item.type;
    if (t === 'bandage') { P.push([new THREE.CylinderGeometry(0.07, 0.07, 0.12, 16), mtx(0, 0, 0, 0, 0, Math.PI / 2), 0xf1ede2]); B(0, -0.06, 0.08, 0.1, 0.005, 0.18, 0xf1ede2); }
    else if (t === 'medkit') { B(0, 0, 0, 0.36, 0.22, 0.26, 0xf4f4f2); B(0, 0.112, 0, 0.16, 0.01, 0.05, 0xd1202a); B(0, 0.112, 0, 0.05, 0.01, 0.16, 0xd1202a); B(0, 0.13, 0, 0.12, 0.03, 0.03, 0x333333); }
    else { const big = t === 'bigshield'; P.push([new THREE.CylinderGeometry(big ? 0.11 : 0.07, big ? 0.12 : 0.08, big ? 0.3 : 0.2, 16), mtx(0, 0, 0), big ? 0x2a7bff : 0x6cc8ff]); P.push([new THREE.CylinderGeometry(0.04, 0.04, 0.05, 12), mtx(0, big ? 0.17 : 0.12, 0), 0xffffff]); }
  } else pickGeo(item.pick || PICK0, P);
  if (item.kind === 'p' && item.pick && item.pick.size > 1) for (const it of P) it[1] = it[1].clone().premultiply(new THREE.Matrix4().makeScale(item.pick.size, item.pick.size, item.pick.size));
  for (const part of P) {
    if (part[3]) continue;
    const color = part[2];
    if (item.kind === 'p') part[3] = color === (item.pick || PICK0).h ? FIBER : MET;
    else if (item.kind === 'g' || item.kind === 'c') part[3] = color === 0x1c1e21 || color === 0x2a2d31 ? RUB : color === 0xc9ced4 ? MET : PLA;
  }
  const g = mergeTagged(P); g.computeBoundingSphere(); geoCache.set(key, g); return g;
}
// El cuello y la boquilla forman parte del perfil de látex. El hilo sale
// del mismo nudo en el recogible, el racimo desplegado y la balsa.
function balloonParts(parts, raft=false) {
  const colors=[0xd74334,0x377fce,0xecad30,0x42ad76,0xaf438b];
  const scale=raft ? 2.35 : .16;
  const profile=[[.032,0],[.014,.038],[.032,.055],[.024,.074],[.108,.155],
    [.228,.288],[.292,.433],[.297,.568],[.243,.692],[.141,.784],[.001,.816]];
  const latex=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),14);
  const V=(x,y,z)=>new THREE.Vector3(x,y,z).multiplyScalar(scale);
  for (let i=0;i<5;i++) {
    const angle=i*Math.PI*.4+.21, x=Math.cos(angle), z=Math.sin(angle);
    const r=raft ? .52 : .372, height=[1.02,1.35,1.12,1.44,1.08][i];
    const knot=V(x*r,height,z*r);
    const axis=new THREE.Vector3(x*(raft ? -.035 : .29),1,z*(raft ? -.035 : .29)).normalize();
    const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
    const k=scale*(1+.036*Math.sin(i*4));
    const matrix=new THREE.Matrix4().compose(knot,q,new THREE.Vector3(k,k,k));
    parts.push([latex,matrix,colors[i],PLA]);
    const start=raft ? V(x*.615,0,z*.615) : V(x*.014,0,z*.014);
    const end=knot.clone().addScaledVector(axis,k*.045);
    const bend=start.clone().lerp(end,.53).add(V(-.016*z,0,.021*x-.028));
    const path=new THREE.QuadraticBezierCurve3(start,bend,end);
    parts.push([new THREE.TubeGeometry(path,4,.007*scale,4),null,i%2 ? 0x795537 : 0xe3cf9f,FIBER]);
  }
  if (!raft) {
    parts.push([new THREE.CylinderGeometry(.005,.006,.011,8),mtx(0,.005,0),0xa76a2b,PNT]);
    parts.push([new THREE.TorusGeometry(.008,.002,4,10),mtx(0,-.005,0),0xadafa9,ALLOY]);
  }
}
let raftBalloons=null, balloonHarness=null;
export function makeBalloons(raft=false) {
  if (raft && !raftBalloons) {
    const parts=[]; balloonParts(parts,true); raftBalloons=mergeTagged(parts);
  }
  const bunch=new THREE.Mesh(raft ? raftBalloons : itemGeo({kind:'g',type:'globos'}),M.weapon);
  bunch.castShadow=true;
  if (raft) { bunch.position.y=.659; return bunch; }
  bunch.scale.setScalar(6.25);
  if (!balloonHarness) {
    const straps=[];
    for (const side of [-1,1]) {
      const points=[[0,-.073,0],[.101,-.12,.066],[.13,-.1,.183],[.1,-.225,.32]];
      const path=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(side*x,y,z)));
      straps.push([new THREE.TubeGeometry(path,6,.026,4),null,0x453f36]);
      straps.push([BOXG,mtx(.093*side,-.119,.063,0,-side*.91,0,.027,.057,.047),0xb69869]);
    }
    balloonHarness=mergeColored(straps);
  }
  const g=new THREE.Group();
  g.add(bunch,new THREE.Mesh(balloonHarness,M.paintFlat));
  return g;
}
// Un bastidor por color para los dos modos de disparo. Los LED quedan
// enrasados con la carcasa y se ven desde ambas entradas.
const portalFrames=new Map();
let portalFilm, portalCircle;
function portalFrame(color) {
  const parts=[], light=GLW(color,3.2), steel=0xa7b0b3, dark=0x273239;
  const band=(profile,tint,finish)=>{
    const shape=new THREE.LatheGeometry(profile.map(([r,z])=>new THREE.Vector2(r,z)),36);
    parts.push([shape,mtx(0,0,0,Math.PI/2),tint,finish]);
  };
  band([[.966,.104],[.94,.066],[.94,-.066],[.966,-.104]],dark,MET);
  band([[.966,-.104],[1.06,-.104]],light,0);
  band([[1.06,-.104],[1.116,-.104],[1.16,-.056]],0xd2d5cf,PNT);
  band([[1.16,-.056],[1.16,.056]],dark,RUB);
  band([[1.16,.056],[1.116,.104],[1.06,.104]],0xd2d5cf,PNT);
  band([[1.06,.104],[.966,.104]],light,0);
  for (let i=0;i<12;i++) {
    const a=i*Math.PI/6, x=Math.cos(a), y=Math.sin(a);
    parts.push([BOXG,mtx(x*1.061,y*1.061,0,0,0,a,.208,.058,.225),dark,RUB]);
    if (i%3===0) {
      parts.push([BOXG,mtx(x*1.088,y*1.088,0,0,0,a,.147,.138,.243),steel,ALLOY]);
      parts.push([BOXG,mtx(x*1.094,y*1.094,0,0,0,a,.065,.086,.248),light,0]);
    }
  }
  // Dos apoyos cortos. La abertura permanece a 1,20 m sobre el piso.
  for (const side of [-1,1]) {
    parts.push([BOXG,mtx(.37*side,-1.165,0,0,0,0,.284,.07,.382),dark,RUB]);
    parts.push([BOXG,mtx(.37*side,-1.091,0,0,0,-side*.31,.134,.168,.2),steel,MET]);
  }
  return mergeTagged(parts);
}
function portalTexture() {
  // Vetas de luz en una sola muestra de textura. El centro translúcido
  // deja ver al jugador al cruzar, el borde se funde con el aro iluminado.
  const n=256, data=new Uint8Array(n*n*4);
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const x=(i+.5)*2/n-1, y=(j+.5)*2/n-1, r=Math.hypot(x,y), a=Math.atan2(y,x);
    const warp=r+.036*Math.sin(3*a+8*r)+.014*Math.sin(6*a-19*r);
    const curl=.5+.5*Math.sin(32*warp+2*a);
    const veins=(.5+.5*Math.sin(82*warp-3*a))*curl;
    const edge=smooth(.61,.97,r);
    const glow=.12+(.16*curl*curl+.31*veins**4)*smooth(.05,.44,r)+.68*edge;
    const k=4*(j*n+i);
    data[k]=data[k+1]=data[k+2]=150+105*edge;
    data[k+3]=255*Math.min(1,glow)*(1-smooth(.97,1,r));
  }
  const map=new THREE.DataTexture(data,n,n);
  map.generateMipmaps=true; map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter; map.needsUpdate=true;
  return map;
}
export function makePortal(color) {
  if (!portalFilm) {
    portalFilm=portalTexture();
    portalCircle=new THREE.CircleGeometry(1,36);
  }
  if (!portalFrames.has(color)) {
    const membrane=new THREE.MeshBasicMaterial({
      color:new THREE.Color(color).multiplyScalar(2.1),map:portalFilm,
      transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false
    });
    membrane.forceSinglePass=true;
    portalFrames.set(color,{frame:portalFrame(color),membrane});
  }
  const {frame,membrane}=portalFrames.get(color);
  const g=new THREE.Group(), rim=new THREE.Mesh(frame,M.weapon), disc=new THREE.Mesh(portalCircle,membrane);
  rim.position.y=disc.position.y=1.2;
  rim.name='Marco'; disc.name='Membrana'; disc.visible=false;
  g.add(rim,disc);
  return g;
}

// Mismo perfil de protección y bastidor en la mano y en la pista.
function trampolineFrame(parts, color, small) {
  const legs=0x929b9e, rubber=0x242932;
  const pad=[[1.244,.5],[1.408,.49],[1.45,.521],[1.449,.595],[1.403,.636],
    [1.282,.636],[1.236,.6],[1.244,.5]].map(([r,y])=>new THREE.Vector2(r,y));
  parts.push([new THREE.LatheGeometry(pad,small ? 20 : 36),mtx(),color,PLA]);
  const post=new THREE.CylinderGeometry(.04,.04,.47,6,1,true);
  const foot=new THREE.CylinderGeometry(.061,.073,.068,6);
  const bar=new THREE.CylinderGeometry(.037,.037,1.31,6,1,true);
  for (let i=0;i<6;i++) {
    const a=i*Math.PI/3, x=Math.sin(a)*1.31, z=Math.cos(a)*1.31;
    parts.push([post,mtx(x,.29,z),legs,MET]);
    parts.push([foot,mtx(x,.034,z),rubber,RUB]);
    if (i%2===0) {
      const angle=a+Math.PI/6;
      parts.push([bar,mtx(Math.sin(angle)*1.134,.06,Math.cos(angle)*1.134,0,angle,Math.PI/2),legs,MET]);
    }
    if (!small) parts.push([BOXG,mtx(x,.64,z,0,a,0,.052,.012,.143),rubber,RUB]);
  }
  if (small) {
    parts.push([new THREE.CylinderGeometry(1.244,1.244,.023,24),mtx(0,.55,0),0x192844,RUB]);
    for (const a of [0,Math.PI/2]) parts.push([BOXG,mtx(0,.565,0,0,a,0,.43,.008,.088),0xe7d6b2,FIBER]);
    const scale=mtx(0,-.099,0,0,0,0,.116,.215,.116);
    for (const part of parts) part[1].premultiply(scale);
    return;
  }
  const wire=[];
  for (let i=0;i<=10;i++) {
    const a=i*Math.PI*.5, r=i && i<10 ? .021 : 0;
    wire.push(new THREE.Vector3(r*Math.cos(a),.555+r*Math.sin(a),1.127+i*.014));
  }
  const spring=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire),10,.007,3);
  for (let i=0;i<12;i++) parts.push([spring,mtx(0,0,0,0,i*Math.PI/6),0xc7c5b8,ALLOY]);
}
let trampolineBed;
const trampolineFrames=new Map();
function makeTrampolineBed() {
  const cv=document.createElement('canvas'); cv.width=cv.height=512;
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#1a2a4a'; ctx.fillRect(0,0,512,512);
  ctx.translate(256,256);
  ctx.fillStyle='#e3d9c2'; ctx.fillRect(-47,-8,94,16); ctx.fillRect(-8,-47,16,94);
  for (const [r,w,c] of [[244,24,'#0c1929'],[214,6,'#a0b6bf'],[224,2,'#708794'],[239,2,'#a1a294'],[249,2,'#a1a294']]) {
    if (r===239) ctx.setLineDash([4,4]);
    ctx.strokeStyle=c; ctx.lineWidth=w; ctx.beginPath(); ctx.arc(0,0,r,0,Math.PI*2); ctx.stroke();
  }
  ctx.fillStyle='rgba(0,0,0,.15)';
  for (let i=-256;i<256;i+=4) { ctx.fillRect(i,-256,1,512); ctx.fillRect(-256,i,512,1); }
  const map=new THREE.CanvasTexture(cv); map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=ANISO;
  const material=new THREE.MeshStandardMaterial({map,normalMap:T.fabric.nmap,normalScale:new THREE.Vector2(.34,.34),roughness:.85,side:THREE.DoubleSide});
  // El centro sigue a P.mat; la compensación radial mantiene el borde
  // unido al bastidor durante los 25 cm de flexión.
  const p=[0,.005,0], uv=[.5,.5], bend=[0,0,0], normals=[0,0,0], indices=[], n=36;
  for (let ring=1;ring<=4;ring++) for (let i=0;i<n;i++) {
    const t=ring/4, a=i*2*Math.PI/n, x=t*Math.sin(a), z=t*Math.cos(a);
    p.push(x*1.15,.005,z*1.15); uv.push(.5+x*.5,.5+z*.5); bend.push(0,.25*t*t,0);
    const slope=.5/1.15, inv=1/Math.hypot(1,t*slope);
    normals.push(-x*slope*inv,inv-1,-z*slope*inv);
    const j=1+(ring-1)*n+i, next=1+(ring-1)*n+(i+1)%n;
    if (ring===1) indices.push(0,j,next);
    else indices.push(j-n,j,next,next,next-n,j-n);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(indices); geo.computeVertexNormals();
  geo.morphTargetsRelative=true;
  geo.morphAttributes.position=[new THREE.Float32BufferAttribute(bend,3)];
  geo.morphAttributes.normal=[new THREE.Float32BufferAttribute(normals,3)];
  return new THREE.Mesh(geo,material);
}
function flexTrampoline() {
  this.morphTargetInfluences[0]=clamp((.55-this.position.y)*4,0,1);
}
export function makeTrampoline(color) {
  let frame=trampolineFrames.get(color);
  if (!frame) {
    const parts=[];
    trampolineFrame(parts,color,false);
    frame=mergeTagged(parts);
    trampolineFrames.set(color,frame);
  }
  if (!trampolineBed) trampolineBed=makeTrampolineBed();
  const g=new THREE.Group(), mat=trampolineBed.clone(), support=new THREE.Mesh(frame,M.weapon);
  mat.name='Lona'; mat.position.y=.55;
  mat.onBeforeRender=mat.onBeforeShadow=flexTrampoline;
  for (const mesh of [mat,support]) { mesh.castShadow=mesh.receiveShadow=true; g.add(mesh); }
  return {g,mat};
}
// Piezas de equipo visibles como recogibles y en el inventario.
function detailedEquipment(type, parts, fabric = 0xb7372b) {
  const add = (geo, color, material, ...transform) => parts.push([geo, mtx(...transform), color, material]);
  const round = (x,y,z,w,h,d,c,m=PLA,r=.009) => add(new RoundedBoxGeometry(w,h,d,1,Math.min(r, .46 * Math.min(w,h,d))),c,m,x,y,z);
  const cylinder = (x,y,z,r,h,c,m=MET, angle=0) => add(new THREE.CylinderGeometry(r,r,h,20),c,m,x,y,z,0,0,angle);
  const ring = (x,y,z,r,t,c,m=MET, angle=Math.PI/2) => add(new THREE.TorusGeometry(r,t,5,20),c,m,x,y,z,angle);
  const box = (x,y,z,w,h,d,c,m=PNT,rx=0,ry=0,rz=0) => add(BOXG,c,m,x,y,z,rx,ry,rz,w,h,d);
  const graphite = 0x323638, alloy = 0xaeb3af, pale = 0xe5dcc6;
  if (type === 'trampolin') {
    trampolineFrame(parts,0x3a8ae8,true);
  } else if (type === 'globos') {
    balloonParts(parts);
  } else if (type === 'turbo') {
    round(0,-.035,.02,.102,.034,.257,0xd1c6b6,RUB,.012);
    round(0,-.003,.052,.094,.041,.183,0x7e5047,PLA,.017);
    round(0,.027,-.059,.088,.104,.105,0x773e36,PLA,.018);
    round(0,.061,-.062,.065,.035,.072,graphite,RUB,.01);
    for (let j=0;j<5;j++) {
      const z = -.023 + j * .017;
      box(0,.025 - j * .002,z,.061,.006,.006,pale,PLA,0,.16*(j%2?1:-1));
      box(0,-.052,z + .028,.066,.006,.01,graphite,RUB);
    }
    for (const side of [-1,1]) box(side*.052,-.034,-.001,.004,.008,.105,0xb39759,ALLOY);
  } else if (type === 'radar') {
    round(0,-.002,0,.12,.164,.048,graphite,PLA,.015);
    round(0,.027,.027,.094,.078,.008,0x20272a,RUB,.003);
    round(0,.027,.031,.079,.065,.004,0x337c5e,GLS,.002);
    ring(0,.027,.035,.024,.001,0x7ab892,PNT,0);
    for (const axis of [0,Math.PI/2]) box(0,.027,.034,.049,.001,.002,0x69a585,PNT,0,0,axis);
    box(.011,.04,.036,.023,.002,.002,0xd0dd9d,PNT,0,0,.78);
    for (let i=0;i<3;i++) round((i-1)*.03,-.046,.026,.02,.022,.008,0x515754,RUB,.004);
    cylinder(.038,.105,0,.007,.072,graphite,PLA,-.15);
    cylinder(.038,.078,0,.009,.022,alloy,MET,-.15);
  } else if (type === 'brujula') {
    cylinder(0,0,0,.09,.027,0x9b7744,ALLOY);
    cylinder(0,.016,0,.077,.004,0xddd1ad,PLA);
    ring(0,.019,0,.083,.004,0x767064,ALLOY);
    for (let i=0;i<24;i++) {
      const a=i*Math.PI/12, r=i%6===0?.064:.069;
      box(Math.sin(a)*r,.020,Math.cos(a)*r,.002,.001,i%6===0?.015:.007,0x4d483f,PNT,0,a);
    }
    const needle = new THREE.ConeGeometry(.012,.073,3);
    add(needle,0xa63f37,PNT,0,.024,.034,Math.PI/2);
    add(needle,0x444947,MET,0,.024,-.029,-Math.PI/2);
    cylinder(0,.026,0,.009,.005,alloy,MET);
    ring(0,-.001,-.098,.016,.003,alloy,MET,0);
  } else if (type === 'miel' || type === 'jabon') {
    const soap = type === 'jabon', body = soap ? 0x5c9a9d : 0xb97632;
    round(0,-.018,0,.112,.137,.094,body,soap?PLA:GLS,.024);
    round(0,-.018,.048,.081,.065,.004,soap?0xcad8c4:0xe0c08a,PLA,.002);
    for (let i=0;i<3;i++) box(0,.002-i*.015,.052,.054-i*.007,.003,.002,0x596054);
    cylinder(0,.066,0,.039,.028,soap?0xc6c7ba:0x8b7141,MET);
    for (const sign of [-1,1]) ring(0,.065+sign*.008,0,.038,.0019,0x887453,ALLOY);
    if (soap) {
      cylinder(0,.088,0,.013,.029,alloy);
      round(0,.109,.016,.042,.017,.069,0xced2c4,PLA,.006);
      box(0,.105,.052,.021,.008,.007,graphite,RUB);
    }
  } else if (type === 'bateria') {
    cylinder(0,-.009,0,.05,.185,0x4c6567,PLA);
    cylinder(0,.09,0,.049,.014,alloy,MET);
    cylinder(0,-.105,0,.05,.013,alloy,MET);
    cylinder(0,.105,0,.018,.02,alloy,CHR);
    for (let i=0;i<3;i++) ring(0,-.058+i*.007,0,.05,.002,graphite,RUB);
    box(0,.017,.05,.038,.082,.004,0xcdcab2,PLA);
    for(let i=0;i<3;i++) box(0,.011+i*.012,.053,.026-i*.005,.003,.003,0x50584c,PLA);
  } else if (type === 'silbato') {
    round(0,0,0,.125,.05,.06,0xaeb2ab,MET,.017);
    round(.066,.002,0,.078,.035,.044,alloy,ALLOY,.006);
    box(.099,.002,0,.004,.014,.029,graphite,RUB);
    box(.035,.025,0,.032,.002,.025,graphite,RUB);
    ring(-.076,0,0,.028,.0045,alloy,CHR,0);
    for (let i=0;i<3;i++) box(-.022+i*.009,.026,0,.002,.002,.035,0x696e65,MET);
  } else if (type === 'reloj') {
    const glass = new THREE.LatheGeometry([[.037,-.075],[.046,-.051],[.039,-.027],[.014,-.004],[.014,.004],[.039,.027],[.046,.051],[.037,.075]].map(([r,y])=>new THREE.Vector2(r,y)),24);
    add(glass,0x9b845f,GLS,0,0,0);
    for (const y of [-.088,.088]) {
      cylinder(0,y,0,.065,.021,0x74563e,FIBER);
      ring(0,y,0,.059,.004,0x9d7f55,ALLOY);
    }
    for(const a of [0,2*Math.PI/3,4*Math.PI/3]) cylinder(Math.sin(a)*.055,0,Math.cos(a)*.055,.005,.171,0x9e865f,ALLOY);
  } else if (type === 'sorpresa') {
    round(0,-.027,0,.189,.145,.189,0x8e5346,PLA,.014);
    round(0,.061,0,.204,.041,.204,0xa16b55,PLA,.006);
    for (const side of [-1,1]) {
      box(0,-.015,side*.097,.034,.168,.005,0xc0a46e,FIBER);
      box(side*.097,-.015,0,.005,.168,.034,0xc0a46e,FIBER);
      ring(side*.028,.1,0,.031,.006,0xb39154,FIBER,side*.49);
    }
    box(0,.083,0,.032,.005,.202,0xc0a46e,FIBER);
    box(0,.084,0,.203,.005,.032,0xc0a46e,FIBER);
  } else if (type === 'paraguas') {
    // Gajos tensados entre varillas. Se ve el forro al mirar desde abajo.
    const point = (t, u) => {
      const a = u * Math.PI/4, fold = Math.sin(u * Math.PI);
      const r = .174 * t * (1 - .048 * t * fold);
      return new THREE.Vector3(Math.sin(a)*r, .146 - .079*t*t + .012*t*fold, Math.cos(a)*r);
    };
    const cloth = (start, end, rows) => {
      const vertices = [], indices = [];
      for (let row=0; row<=rows; row++) for (let i=0; i<=4; i++) {
        vertices.push(...point(start+(end-start)*row/rows, i/4).toArray());
        const k = row*5+i;
        if (row && i) indices.push(k-6,k-5,k, k-6,k,k-1);
      }
      const panel = new THREE.BufferGeometry();
      panel.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      panel.setIndex(indices); panel.computeVertexNormals();
      const lining = panel.clone();
      lining.setIndex(indices.slice().reverse());
      lining.computeVertexNormals();
      return [panel,lining];
    };
    const [panel,lining] = cloth(.022,.936,5), [hem,inside] = cloth(.936,1,1);
    const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0,.25,.5,.75,1].map(t=>point(t,0))),6,.0016,5);
    const stay = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(0,.057,0),point(.55,0)),1,.0018,5);
    for (let i=0; i<8; i++) {
      const a = i*Math.PI/4;
      const dye = i%2 ? 0xefe2c4 : fabric;
      for (const g of [panel,lining]) add(g,dye,FIBER,0,0,0,0,a);
      for (const g of [hem,inside]) add(g,0x222f3a,FIBER,0,0,0,0,a);
      add(rib,graphite,MET,0,-.001,0,0,a);
      add(stay,alloy,MET,0,-.001,0,0,a);
    }
    cylinder(0,.023,0,.0036,.252,alloy,MET);
    cylinder(0,.058,0,.007,.023,graphite,RUB);
    cylinder(0,.149,0,.008,.012,graphite,RUB);
    cylinder(0,-.089,0,.007,.047,0x754832,FIBER);
    add(new THREE.TorusGeometry(.017,.0068,7,12,Math.PI),0x754832,FIBER,.017,-.112,0,0,0,Math.PI);
    cylinder(.034,-.107,0,.0068,.011,0x754832,FIBER);
  } else if (type === 'patineta') {
    // Cubierta recortada, banda de goma y dos turbinas orientadas hacia abajo.
    const glow = GLW(0x3eeddf,1.9), enamel = 0xd74b28;
    const side = [[.025,-.154],[.049,-.135],[.056,-.093],[.047,-.037],[.047,.037],[.056,.093],[.049,.135],[.025,.154]];
    const outline = new THREE.Shape([...side,...side.slice().reverse().map(([x,z])=>[-x,z])].map(([x,z])=>new THREE.Vector2(x,z)));
    const deck = (y,depth,size,color,tag) => {
      const geo = new THREE.ExtrudeGeometry(outline,{depth,bevelSize:.002,bevelThickness:.0015,bevelSegments:1});
      add(geo,color,tag,0,y,0,-Math.PI/2,0,0,size,size,1);
    };
    deck(-.008,.009,1,graphite,ALLOY);
    deck(.001,.006,1.01,enamel,PNT);
    deck(.007,.003,.91,0x20272c,RUB);
    box(0,.012,0,.011,.0015,.115,0x778483,MET);
    for (const s of [-1,1]) {
      box(s*.048,-.003,0,.004,.004,.090,glow,GLS);
      box(0,.003,s*.156,.043,.005,.004,s<0?GLW(0xff4129):GLW(0xe7fff9),GLS);
      for (let j=0;j<5;j++) box(0,.012,s*(.056+j*.015),.070,.002,.006,0x434f55,RUB,0,s*.16);
      for (const x of [-.028,.028]) cylinder(x,.012,s*.130,.003,.002,alloy,MET);
      const z = s*.09;
      cylinder(0,-.013,z,.045,.012,0x51636a,ALLOY);
      cylinder(0,-.019,z,.037,.005,graphite,RUB);
      ring(0,-.021,z,.040,.0027,glow,GLS);
      cylinder(0,-.022,z,.012,.006,alloy,CHR);
      for (let i=0;i<8;i++) {
        const a = i*Math.PI/4;
        box(.023*Math.sin(a),-.022,z+.023*Math.cos(a),.008,.002,.024,alloy,MET,0,a+.35);
      }
    }
  } else if (type === 'escudo') {
    // Burbuja de protección portátil con cúpula de vidrio y aro de carga.
    add(new THREE.SphereGeometry(.103,20,14),0x4479ac,GLS,0,.014,0);
    cylinder(0,-.085,0,.079,.036,graphite,ALLOY);
    cylinder(0,-.066,0,.091,.014,alloy,MET);
    ring(0,-.078,0,.079,.003,GLW(0x62dfff),GLS);
    ring(0,.012,0,.111,.007,0x94744d,ALLOY);
    const strut = new THREE.BoxGeometry(.022,.086,.014).rotateX(.28);
    for(let i=0;i<4;i++) {
      const a=i*Math.PI/2;
      add(strut,graphite,MET,.095*Math.sin(a),-.026,.095*Math.cos(a),0,a);
      cylinder(.111*Math.sin(a),.013,.111*Math.cos(a),.011,.019,GLW(0x71e5ff),GLS);
    }
  } else if (type === 'escalera') {
    for (const side of [-1,1]) {
      round(side*.061,0,0,.028,.313,.028,0x959b99,MET,.004);
      round(side*.061,-.145,0,.036,.037,.034,graphite,RUB,.005);
      for (const y of [-.075,.078]) round(side*.061,y,.016,.032,.028,.016,0x52595b,PLA,.003);
    }
    for(let i=0;i<6;i++) box(0,-.121 + i*.047,0,.122,.013,.024,alloy,MET);
  } else return false;
  return true;
}

/* picos de la tienda: forma + colores */
const PICK0 = { shape: 'pico', h: 0x6a4426, m: 0x55595e, a: 0x46f2e2 };
function pickGeo(pk, P) {
  const glw = (c, k = 1.4) => (pk.glow ? GLW(c, k) : c), h = pk.h, a = glw(pk.a), m = pk.glowHead ? GLW(pk.m, 0.9) : pk.m;
  const Bx = (x, y, z, sx, sy, sz, c, rz = 0) => P.push([BOXG, mtx(x, y, z, 0, 0, rz, sx, sy, sz), c]);
  const Co = (x, y, z, r, l, c, rz) => P.push([new THREE.ConeGeometry(r, l, 8), mtx(x, y, z, 0, 0, rz), c]);
  const Sp = (x, y, z, r, c, sx = 1, sy = 1, sz = 1) => P.push([new THREE.SphereGeometry(r, 12, 10), mtx(x, y, z, 0, 0, 0, sx, sy, sz), c]);
  const turned = (profile, transform, color, material, sides = 14) => {
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);
    P.push([geo, transform, color, material]);
  };
  const handle = (len = 0.82, r = 0.022) => {
    const half = len / 2;
    turned([
      [0, -half], [r * .75, -half], [r * 1.05, -half + .018], [r * 1.12, -half + .09],
      [r * .83, -.12 * len], [r * .79, .11 * len], [r, .36 * len],
      [r * .89, half], [0, half],
    ], mtx(0, 0, 0, 0, 0, 0, 1, 1, .86), h, FIBER);
    for (const [y, radius, length] of [[-half + .023, r * 1.12, .030], [half - .047, r * 1.26, .051]]) {
      turned([[radius * .87, -length / 2], [radius, -length * .39], [radius, length * .39], [radius * .87, length / 2]],
        mtx(0, y, 0, 0, 0, 0, 1, 1, .91), pk.m, MET, 12);
    }
  };
  const forged = (outline, depth, bevel, color, material = MET) => {
    const shape = new THREE.Shape(outline.map(([x,y]) => new THREE.Vector2(x,y)));
    const mesh = new THREE.ExtrudeGeometry(shape, {
      depth, steps: 1, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1,
    });
    P.push([mesh, mtx(0, 0, -depth / 2), color, material]);
  };
  const rivets = (x, y, z) => {
    const button = new THREE.CylinderGeometry(.009, .011, .005, 9);
    for (const side of [-1, 1]) P.push([button, mtx(x, y, z * side, Math.PI / 2), 0x9da3a5, ALLOY]);
  };
  const s = pk.shape;
  if (s === 'pico' || s === 'doble') {
    handle();
    const twin = s === 'doble';
    const shoulder = [[-.065,.411],[.065,.412],[.17,.388],[.255,.352],[.287,.327],[.274,.312],[.225,.337],[.12,.353],[.049,.365]];
    const left = twin ? shoulder.map(([x,y]) => [-x,y]).reverse() :
      [[-.046,.357],[-.122,.337],[-.238,.307],[-.276,.319],[-.279,.347],[-.159,.374],[-.081,.405]];
    forged([...shoulder, ...left], .038, .006, m);
    forged([[.253,.353],[.288,.338],[.337,.303],[.331,.295],[.299,.301],[.266,.320]], .018, .0035, a, PNT);
    if (twin) forged([[-.249,.353],[-.283,.337],[-.332,.301],[-.326,.295],[-.295,.301],[-.261,.322]], .018, .0035, a, PNT);
    turned([[.027,-.034],[.036,-.022],[.037,.018],[.027,.036]], mtx(0,.383,0), m, MET);
    rivets(0, .384, .037);
  } else if (s === 'martillo') {
    handle(.78, .026);
    forged([[-.111,.425],[-.062,.46],[.063,.46],[.103,.425],[.103,.372],[.058,.34],[-.057,.34],[-.111,.368]], .098, .012, m);
    for (const side of [-1,1]) {
      turned([[0,-.065],[.057,-.065],[.063,-.048],[.057,-.009],[.067,.008],[.069,.042],[.059,.047],[0,.047]],
        mtx(side*.121,.4,0,0,0,-side*Math.PI/2,1,1,.92), m, MET, 12);
      turned([[.057,-.007],[.064,-.004],[.064,.004],[.057,.007]],
        mtx(side*.141,.4,0,0,0,-side*Math.PI/2,1,1,.92), a, PNT, 12);
    }
    rivets(0,.404,.060);
  } else if (s === 'pala') {
    handle(.80,.022);
    const outline = [[-.032,.370],[-.095,.402],[-.107,.471],[-.095,.545],[-.051,.600],[0,.622],[.051,.600],[.095,.545],[.107,.471],[.095,.402],[.032,.370]];
    const blade = new THREE.BufferGeometry(), vertices = [0,.475,.027], triangles = [];
    for (const [x,y] of outline) vertices.push(x,y,.006);
    for (let i=0;i<outline.length;i++) triangles.push(0, 1 + (i+1)%outline.length, 1+i);
    blade.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
    blade.setIndex(triangles);
    blade.computeVertexNormals();
    P.push([blade, mtx(), m, MET]);
    forged(outline,.012,.004,m);
    turned([[.026,0],[.029,.019],[.024,.091],[.012,.12],[0,.122]], mtx(0,.349,.032), m, MET);
    rivets(0,.384,.056);
  } else if (s === 'hacha') {
    handle(.82,.023);
    forged([[-.058,.398],[-.040,.43],[.065,.439],[.15,.477],[.195,.449],[.198,.359],[.174,.299],[.111,.319],[.050,.336],[-.053,.335]], .046, .007, m);
    forged([[.150,.477],[.174,.483],[.206,.455],[.218,.405],[.216,.358],[.185,.295],[.174,.299],[.198,.359],[.195,.449]], .023, .0035, a, ALLOY);
    rivets(-.014,.382,.034);
  }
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
  /* Lanza Serpiente: el palo es el cuerpo de una serpiente con escamas; de la boca sale la punta */
  else if (s === 'lanza-serpiente') {
    /* asta de fresno, puño de cuero, una serpiente de bronce enroscada y moharra de acero con nervio */
    const T = (geo, m, c, k) => P.push([geo, m, c, k]);
    const ASH = 0x8a6a46, LEATHER = 0x4a2c1c, BRONZE = 0x9a7a44, VERDI = 0x5f7d5a, STEEL = 0xc9ced2;
    T(new THREE.CylinderGeometry(0.0155, 0.0175, 1.0, 14), mtx(0, -0.04, 0), ASH, FIBER);
    for (let i = 0; i < 16; i++) T(new THREE.TorusGeometry(0.0185, 0.0042, 6, 16), mtx(0, -0.36 + i * 0.0135, 0, Math.PI / 2 + 0.16, 0, 0), i % 2 ? LEATHER : 0x5a3826, RUB);
    for (const y of [-0.37, -0.145]) T(new THREE.CylinderGeometry(0.021, 0.021, 0.012, 16), mtx(0, y, 0), BRONZE, ALLOY);
    T(new THREE.CylinderGeometry(0.019, 0.012, 0.05, 14), mtx(0, -0.56, 0), BRONZE, ALLOY);
    T(new THREE.SphereGeometry(0.013, 12, 8), mtx(0, -0.588, 0), BRONZE, ALLOY);
    /* la serpiente: cuerpo de anillos cada vez más gruesos, del lado de la cola al cuello */
    const N = 70, pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * Math.PI * 2 * 3.1, r = 0.029 - t * 0.002; pts.push([new THREE.Vector3(Math.cos(a) * r, -0.08 + t * 0.47, Math.sin(a) * r), 0.0035 + Math.pow(t, 0.7) * 0.0085]); }
    for (let i = 1; i <= N; i++) {
      const [a0, r0] = pts[i - 1], [a1, r1] = pts[i], d = a1.clone().sub(a0), L = d.length();
      T(new THREE.CylinderGeometry(r1, r0, L * 1.15, 10), new THREE.Matrix4().compose(a0.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), i % 3 ? VERDI : 0x4d6a48, ALLOY);
      if (i % 2 === 0) T(new THREE.SphereGeometry(r1 * 0.55, 6, 4), mtx(a1.x * 1.32, a1.y, a1.z * 1.32), 0xb79a5a, ALLOY);
    }
    /* cabeza: triangular, con escamas sobre los ojos, ojos de vidrio ámbar y lengua bífida */
    const hy = 0.405, head = new THREE.Matrix4().compose(new THREE.Vector3(0.012, hy, 0.03), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0.35, 0)), new THREE.Vector3(1, 1, 1));
    const H = (geo, m, c, k) => T(geo, head.clone().multiply(m), c, k);
    H(new THREE.SphereGeometry(0.019, 14, 10), mtx(0, 0, 0.004, 0, 0, 0, 1.05, 0.62, 1.45), VERDI, ALLOY);
    H(new THREE.SphereGeometry(0.014, 12, 8), mtx(0, -0.004, 0.024, 0, 0, 0, 0.9, 0.5, 1.1), 0x6f8d66, ALLOY);
    for (const sx of [-1, 1]) {
      H(new THREE.SphereGeometry(0.0055, 10, 8), mtx(sx * 0.0135, 0.004, 0.014), 0xd99a24, GLS);
      H(new THREE.BoxGeometry(0.0012, 0.0055, 0.0018), mtx(sx * 0.0175, 0.004, 0.0165, 0, sx * 0.9, 0), 0x0b0b0b, GLS);
      H(new THREE.SphereGeometry(0.007, 8, 6), mtx(sx * 0.012, 0.009, 0.012, 0, 0, 0, 1.2, 0.45, 1.3), 0x4d6a48, ALLOY);
      H(new THREE.BoxGeometry(0.0016, 0.0009, 0.016), mtx(sx * 0.0022, -0.008, 0.046, 0, sx * 0.25, 0), 0x8a1e24, RUB);
    }
    H(new THREE.BoxGeometry(0.003, 0.0012, 0.014), mtx(0, -0.008, 0.036), 0x8a1e24, RUB);
    /* moharra: hoja de acero con nervio central, cubo de bronce y anillo */
    T(new THREE.CylinderGeometry(0.0165, 0.02, 0.07, 16), mtx(0, 0.485, 0), BRONZE, ALLOY);
    T(new THREE.TorusGeometry(0.019, 0.0035, 6, 18), mtx(0, 0.455, 0, Math.PI / 2), 0x7a5e32, ALLOY);
    T(new THREE.TorusGeometry(0.017, 0.003, 6, 18), mtx(0, 0.516, 0, Math.PI / 2), 0x7a5e32, ALLOY);
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0); leaf.bezierCurveTo(0.045, 0.03, 0.04, 0.13, 0, 0.24); leaf.bezierCurveTo(-0.04, 0.13, -0.045, 0.03, 0, 0);
    const blade = new THREE.ExtrudeGeometry(leaf, { depth: 0.003, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.004, bevelSegments: 2, curveSegments: 16 }); blade.translate(0, 0, -0.0015);
    T(blade, mtx(0, 0.52, 0), STEEL, CHR);
    T(new THREE.CylinderGeometry(0.0022, 0.0055, 0.2, 6), mtx(0, 0.62, 0, 0, 0, 0, 1, 1, 1.6), 0xaeb3b8, MET);
  }
  /* Hacha Espacio-Temporal: mango de fibra de carbono, pozo gravitatorio torneado, agujero negro con disco de acreción y hoja de cromo con marcas de reloj */
  else if (s === 'u-espacio') {
    const T = (geo, m, c, k) => P.push([geo, m, c, k]);
    const CARB = 0x1d2025, TI = 0x9aa1a8, DARKM = 0x33373d, CHRC = 0xdfe3e7;
    T(new THREE.CylinderGeometry(0.019, 0.022, 0.66, 14), mtx(0, -0.13, 0), CARB, PLA);
    for (let i = 0; i < 9; i++) T(new THREE.TorusGeometry(0.0225, 0.004, 6, 16), mtx(0, -0.42 + i * 0.022, 0, Math.PI / 2), 0x2a2c30, RUB);
    for (const y of [-0.46, -0.21, 0.12]) T(new THREE.CylinderGeometry(0.025, 0.025, 0.016, 18), mtx(0, y, 0), TI, MET);
    T(new THREE.SphereGeometry(0.026, 14, 10), mtx(0, -0.475, 0, 0, 0, 0, 1, 0.7, 1), TI, MET);
    /* pozo gravitatorio: un embudo torneado en metal oscuro con anillos grabados */
    const prof = [[0.022, 0.15], [0.026, 0.19], [0.036, 0.225], [0.055, 0.252], [0.085, 0.27], [0.12, 0.282], [0.15, 0.288]].map(([r, y]) => new THREE.Vector2(r, y));
    T(new THREE.LatheGeometry(prof, 36), mtx(0, 0, 0), DARKM, MET);
    T(new THREE.LatheGeometry(prof.map((v) => new THREE.Vector2(v.x * 0.96, v.y + 0.003)).reverse(), 36), mtx(0, 0, 0), 0x24272c, MET);
    [0.03, 0.045, 0.068, 0.1, 0.135].forEach((r, i) => T(new THREE.TorusGeometry(r, 0.0018, 4, 40), mtx(0, [0.205, 0.233, 0.258, 0.276, 0.286][i] + 0.004, 0, Math.PI / 2), i % 2 ? 0x7fe8f2 : 0x5ac8d8, CHR));
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; T(new THREE.BoxGeometry(0.0016, 0.0016, 0.12), mtx(Math.cos(a) * 0.085, 0.275, Math.sin(a) * 0.085, 0, -a + Math.PI / 2, 0, 1, 1, 1), 0x6a7078, MET); }
    /* el agujero negro: esfera de obsidiana pulida con anillo de fotones */
    const cy = 0.4;
    T(new THREE.SphereGeometry(0.062, 24, 18), mtx(0, cy, 0), 0x050508, GLS);
    T(new THREE.TorusGeometry(0.066, 0.0035, 6, 40), mtx(0, cy, 0, 0, 0, 0), GLW(0xfff2d8, 1.2), 0);
    /* disco de acreción en capas: blanco caliente adentro, naranja y rojo hacia afuera */
    [[0.082, 0.009, 0xfff0d0, 1.5], [0.1, 0.011, 0xffc070, 1.3], [0.12, 0.011, 0xff8a3a, 1.1], [0.14, 0.009, 0xd8502a, 0.8], [0.158, 0.006, 0x8a2a3a, 0.6]]
      .forEach(([R, r, c, k]) => T(new THREE.TorusGeometry(R, r, 6, 48), mtx(0, cy, 0, Math.PI / 2 - 0.32, 0, 0.12, 1, 1, 0.22), GLW(c, k), 0));
    /* armazón: dos aros de titanio que sostienen el agujero, unidos al mango */
    T(new THREE.TorusGeometry(0.175, 0.0065, 8, 48), mtx(0, cy, 0, 0, 0, 0), TI, MET);
    T(new THREE.TorusGeometry(0.175, 0.005, 8, 48), mtx(0, cy, 0, 0, Math.PI / 2, 0), 0x7a8088, MET);
    T(new THREE.CylinderGeometry(0.009, 0.012, 0.09, 10), mtx(0, 0.27, 0), TI, MET);
    /* hoja de hacha: medialuna de cromo con filo y marcas de reloj grabadas */
    const cres = new THREE.Shape();
    cres.moveTo(0.17, -0.12); cres.quadraticCurveTo(0.33, 0, 0.17, 0.14); cres.lineTo(0.165, 0.09); cres.quadraticCurveTo(0.24, 0, 0.165, -0.075); cres.lineTo(0.17, -0.12);
    const bl = new THREE.ExtrudeGeometry(cres, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 2, curveSegments: 20 }); bl.translate(0, 0, -0.004);
    T(bl, mtx(0, cy, 0), CHRC, CHR);
    for (let k = 0; k < 12; k++) { const a = -1.05 + k / 11 * 2.1, R = 0.235; T(new THREE.BoxGeometry(0.012, k % 3 ? 0.002 : 0.0035, 0.0105), mtx(Math.cos(a) * R + 0.005, cy + Math.sin(a) * R, 0, 0, 0, a), 0x2a2e34, MET); }
    T(new THREE.BoxGeometry(0.022, 0.016, 0.012), mtx(0.168, cy - 0.003, 0), TI, MET);
    /* contrapeso trasero y un planeta chiquito en su órbita */
    T(new RoundedBoxGeometry(0.05, 0.06, 0.03, 2, 0.008), mtx(-0.195, cy, 0), DARKM, MET);
    T(new THREE.SphereGeometry(0.018, 14, 10), mtx(-0.12, cy + 0.13, 0.02), 0x3a6a9a, GLS);
    T(new THREE.TorusGeometry(0.026, 0.0012, 4, 24), mtx(-0.12, cy + 0.13, 0.02, 1.2, 0.3, 0), 0xc8b48a, ALLOY);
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
  const r = pk.rar >= 6 || s === 'lanza-serpiente' ? 0 : pk.rar || 0;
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
  if (NUEVOS_TOOL.has(t)) { for (const q of nuevasPartes(t)) P.push(q); }
  else if (t === 'coin') {
    const profile = [
      [0,-.008],[.099,-.008],[.115,-.0115],[.124,-.0115],[.132,-.005],
      [.132,.005],[.124,.0115],[.115,.0115],[.099,.008],[0,.008],
    ];
    const medal = new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),20);
    P.push([medal,mtx(0,0,0,Math.PI/2),0xb17b36,ALLOY]);
    const stamp = new THREE.Shape([[0,.077],[-.077,0],[0,-.077],[.077,0]].map(([x,y])=>new THREE.Vector2(x,y)));
    const insert = new THREE.Path([[0,.050],[.050,0],[0,-.050],[-.050,0]].map(([x,y])=>new THREE.Vector2(x,y)));
    stamp.holes.push(insert);
    const relief = new THREE.ExtrudeGeometry(stamp,{depth:.0026,bevelEnabled:false});
    const center = new THREE.CircleGeometry(.05,4);
    for (const side of [-1, 1]) {
      const rotation = side > 0 ? 0 : Math.PI;
      P.push([relief,mtx(0,0,side*.0081,0,rotation),0x755021,MET]);
      P.push([center,mtx(0,0,side*.0082,0,rotation),0xc79243,ALLOY]);
    }
  } else if (t === 'caja') {
    const panel = (y,w,h,d,r,c,k) => P.push([new RoundedBoxGeometry(w,h,d,1,r),mtx(0,y,0),c,k]);
    panel(-.017,.512,.441,.512,.025,0xc09031,PNT);
    panel(.201,.526,.031,.526,.010,0x292a26,RUB);
    panel(.238,.552,.057,.552,.022,0xdeaa3e,PNT);
    panel(-.239,.535,.058,.535,.017,0x3a3830,RUB);
    const bolt = new THREE.CylinderGeometry(.012,.014,.008,8);
    const mark = GLW(0xffd46f,.92);
    for (let i=0;i<4;i++) {
      const angle = i*Math.PI/2;
      const face = mtx(0,0,0,0,angle);
      const part = (x,y,z,w,h,d,c,k) =>
        P.push([BOXG,mtx(x,y,z,0,0,0,w,h,d).premultiply(face),c,k]);
      part(0,.001,.258,.218,.279,.012,0x363b37,RUB);
      part(0,.18,.264,.159,.036,.020,0x3a342a,MET);
      for (const side of [-1,1]) {
        part(side*.211,-.022,.255,.041,.325,.027,0x7b6844,MET);
        part(side*.165,-.021,.255,.013,.262,.008,0xb38b45,PNT);
        P.push([bolt,mtx(side*.21,.13,.270,Math.PI/2).premultiply(face),0xa4967c,ALLOY]);
      }
      for (const [x,y,w,h] of [[0,.082,.106,.023],[.042,.050,.024,.057],[.020,.019,.066,.019],[0,-.006,.025,.044],[0,-.062,.025,.025]])
        part(x,y,.267,w,h,.005,mark,PLA);
    }
  } else if (t === 'orb') {
    P.push([new THREE.IcosahedronGeometry(0.13, 1), null, GLW(0x28b9f0, 1.75)]);
    P.push([new THREE.TorusGeometry(0.18, 0.012, 5, 24), mtx(0, 0, 0, 1.14), GLW(0xdafaff, 1.5)]);
  }
  else if (t === 'garfio') specialGeo('garfio', P, B, C);
  else if (t === 'impulso') { Cy(0, 0, 0, 0.14, 0.03, 0x2a2d31); Cy(0, 0.018, 0, 0.12, 0.01, GLW(0x6ff7ff, 1.6)); for (let i = 0; i < 4; i++) Tz(0, -0.05 - i * 0.03, 0, 0.06, 0.01, chrome, Math.PI / 2); Cy(0, -0.17, 0, 0.1, 0.03, met); }
  else if (t === 'senuelo') { Cy(0, -0.06, 0, 0.08, 0.05, met); P.push([new THREE.ConeGeometry(0.09, 0.22, 16, 1, true), mtx(0, 0.08, 0, Math.PI), GLW(0x46f2e2, 1.4)]); S(0, 0.2, 0, 0.035, GLW(0x46f2e2, 2.4)); }
  else if (t === 'capa') { B(0, 0, 0, 0.2, 0.06, 0.16, 0x4a5a8a); B(0, 0.035, 0, 0.21, 0.01, 0.17, GLW(0xbfe8ff, 0.8)); B(0, 0.04, -0.06, 0.06, 0.03, 0.03, 0xe0b040); }
  else if (t === 'disfraz') { B(0, 0, 0, 0.18, 0.18, 0.18, 0xb08a5a); B(0, 0, 0.091, 0.04, 0.09, 0.004, 0xf2c230); B(0, 0.065, 0.091, 0.08, 0.025, 0.004, 0xf2c230); B(0, -0.06, 0.091, 0.025, 0.025, 0.004, 0xf2c230); }
  else if (t === 'jetpack') { B(0, 0, -0.02, 0.2, 0.22, 0.08, 0x3a3f44); for (const sx of [-1, 1]) { Cy(sx * 0.06, 0, 0.04, 0.045, 0.24, chrome); P.push([new THREE.ConeGeometry(0.04, 0.06, 12), mtx(sx * 0.06, -0.15, 0.04, Math.PI), GLW(0xff9a2a, 2)]); } B(0, 0.08, -0.02, 0.21, 0.02, 0.085, 0xe8463c); }
  else if (t === 'alas') { for (const sx of [-1, 1]) { B(sx * 0.13, 0.03, 0, 0.24, 0.015, 0.12, 0xf4f6f8, 0); B(sx * 0.13, 0.04, 0, 0.22, 0.004, 0.1, GLW(0x9ad8ff, 1.2)); } Cy(0, 0, 0, 0.03, 0.08, 0xe0b040); }
  else if (t === 'hielo') { Cy(0, -0.1, 0, 0.022, 0.26, 0xd8dde2); Tz(0, 0.03, 0, 0.035, 0.008, 0x9fe8ff, Math.PI / 2); P.push([new THREE.OctahedronGeometry(0.07, 0), mtx(0, 0.12, 0, 0, 0.4, 0, 1, 1.6, 1), GLW(0x9fe8ff, 1.8)]); for (let i = 0; i < 3; i++) { const a = i * 2.1; P.push([new THREE.OctahedronGeometry(0.025, 0), mtx(Math.cos(a) * 0.06, 0.05, Math.sin(a) * 0.06, 0, a, 0.5, 1, 1.8, 1), GLW(0xcff6ff, 1.4)]); } }
  else if (t === 'portal') { Tz(-0.04, 0, 0, 0.1, 0.018, GLW(0xff8a2a, 2.2)); Tz(0.04, 0, 0, 0.1, 0.018, GLW(0x3aa8ff, 2.2), 0); P.push([new THREE.CircleGeometry(0.085, 20), mtx(-0.04, 0, 0.001), GLW(0xffc890, 1)]); }
  else if (t === 'nube') { S(0, 0, 0, 0.09, 0xffffff); S(-0.08, -0.02, 0, 0.065, 0xf4f6f8); S(0.08, -0.02, 0, 0.07, 0xf4f6f8); S(0.03, 0.05, 0.02, 0.06, 0xffffff); }
  else if (t === 'iman') { P.push([new THREE.TorusGeometry(0.09, 0.035, 10, 20, Math.PI), mtx(0, 0.03, 0, 0, 0, 0), 0xe8463c]); for (const sx of [-1, 1]) B(sx * 0.09, -0.04, 0, 0.07, 0.08, 0.07, chrome); }
  else if (t === 'humo') { Cy(0, -0.05, 0, 0.05, 0.16, 0x6a5acd); Cy(0, 0.04, 0, 0.035, 0.03, 0x2a2d31); S(0.02, 0.13, 0, 0.06, 0xff6ab0); S(-0.05, 0.1, 0.02, 0.045, 0x6ac8ff); S(0.06, 0.09, -0.02, 0.04, 0xffe06a); }
  else if (t === 'banana') { P.push([new THREE.TorusGeometry(0.12, 0.032, 10, 18, Math.PI * 0.85), mtx(0, -0.04, 0, 0, 0, 0.3), 0xf2d23a]); B(0.1, 0.06, 0, 0.02, 0.03, 0.02, 0x5a4020); }
  else if (t === 'soplador') { Cy(0, 0.04, 0.02, 0.09, 0.05, 0x3a8ae8, 20); for (let i = 0; i < 3; i++) B(Math.cos(i * 2.1) * 0.04, 0.04, 0.05 + Math.sin(i * 2.1) * 0.04, 0.06, 0.006, 0.025, 0xf4f4f0); B(0, -0.07, 0, 0.035, 0.13, 0.04, 0x2a2d31); }
  else if (t === 'hongo') { Cy(0, -0.03, 0, 0.04, 0.1, 0xf4efe4); P.push([new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mtx(0, 0.02, 0), 0xe8463c]); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; S(Math.cos(a) * 0.06, 0.075, Math.sin(a) * 0.06, 0.014, 0xffffff); } }
  else if (t === 'botas') { B(0, -0.02, 0.02, 0.08, 0.06, 0.16, 0x4ac86a); B(0, 0.05, -0.03, 0.075, 0.1, 0.08, 0x4ac86a); for (let i = 0; i < 3; i++) Tz(0, -0.07 - i * 0.022, 0.02, 0.035, 0.007, chrome, Math.PI / 2); }
  else if (t === 'teletransporte') { B(0, -0.03, 0, 0.08, 0.15, 0.04, 0x2a2d31); S(0, 0.07, 0, 0.04, GLW(0xc08aff, 2.2)); Cy(0.03, 0.08, 0, 0.004, 0.06, chrome, 6); B(0, -0.03, 0.021, 0.05, 0.04, 0.004, GLW(0xc08aff, 1)); }
  else if (t === 'gelatina') { B(0, 0, 0, 0.18, 0.15, 0.12, 0x5ce08a); B(0, 0.08, 0, 0.19, 0.012, 0.13, 0x9af0b0); }
  else if (t === 'cohete') { Cy(0, 0, 0, 0.055, 0.26, 0xf4f4f0); P.push([new THREE.ConeGeometry(0.055, 0.1, 14), mtx(0, 0.18, 0), 0xe8463c]); for (let i = 0; i < 3; i++) { const a = i * 2.094; B(Math.cos(a) * 0.06, -0.1, Math.sin(a) * 0.06, 0.012, 0.08, 0.05, 0xe8463c); } P.push([new THREE.ConeGeometry(0.035, 0.08, 10), mtx(0, -0.17, 0, Math.PI), GLW(0xff9a2a, 2)]); S(0, 0.04, 0.05, 0.02, 0x3a8ae8); }
  else if (t === 'aspiradora') { B(0, 0, 0, 0.14, 0.12, 0.2, 0x8a5cff); Cy(0, 0.02, 0.16, 0.04, 0.14, 0x2a2d31); Cy(0, 0.02, 0.25, 0.06, 0.03, 0xc9ced4); B(0, 0.1, -0.02, 0.03, 0.08, 0.1, 0x2a2d31); S(0, 0.07, 0.06, 0.02, GLW(0x6ff7ff, 1.6)); }
  else if (t === 'camaleon') { Cy(0, -0.04, 0, 0.07, 0.14, 0xc9ced4); Cy(0, 0.04, 0, 0.072, 0.02, 0x2a2d31); for (const [x, c2] of [[-0.03, 0x5ce08a], [0.0, 0xffd23f], [0.03, 0x5cd8ff]]) S(x, 0.07, 0, 0.03, c2); Cy(0.08, 0.05, 0, 0.008, 0.18, 0x6a4426, 6); }
  else if (t === 'burbujas') { B(0, -0.04, 0, 0.16, 0.12, 0.12, 0x5cd8ff); Cy(0, 0.04, 0.08, 0.03, 0.08, 0xffb8f0); for (let i = 0; i < 4; i++) S(-0.08 + i * 0.06, 0.12 + (i % 2) * 0.05, 0.04, 0.03 + (i % 2) * 0.012, 0xd8f4ff); }
  else if (t === 'pogo') { Cy(0, 0, 0, 0.018, 0.4, 0xc9ced4, 8); B(0, 0.08, 0, 0.2, 0.025, 0.06, 0xe8463c); for (let i = 0; i < 5; i++) Tz(0, -0.12 - i * 0.02, 0, 0.03, 0.006, 0x2a2d31, Math.PI / 2); Cy(0, -0.21, 0, 0.03, 0.03, 0x2a2d31); B(0, 0.2, 0, 0.16, 0.02, 0.02, 0x2a2d31); }
  else if (t === 'linterna') { Cy(0, -0.04, 0, 0.035, 0.18, 0x2a2d31); P.push([new THREE.CylinderGeometry(0.06, 0.035, 0.07, 14), mtx(0, 0.08, 0), 0xc9ced4]); Cy(0, 0.115, 0, 0.058, 0.01, GLW(0xfff2a6, 2.4)); B(0.03, -0.02, 0, 0.01, 0.03, 0.02, 0xffd23f); }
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
  /* Balde de Luz: balde de metal con líquido celeste que brilla */
  else if (t === 'balde') {
    /* balde de chapa galvanizada: pared cónica (por fuera y por dentro), borde enrollado, nervios, orejas remachadas y asa de alambre con mango de madera */
    const T = (geo, m, c, k) => P.push([geo, m, c, k]);
    const ZINC = 0xa7aeb2, ZINC2 = 0x8f979c, WIRE = 0x5d6266, WOOD = 0x8a6a42, H0 = -0.115, H1 = 0.125, rb = 0.1, rt = 0.128;
    T(new THREE.CylinderGeometry(rt, rb, H1 - H0, 32, 1, true), mtx(0, (H0 + H1) / 2, 0), ZINC, MET);
    /* pared de adentro: el perfil al revés deja las caras mirando hacia el interior */
    T(new THREE.LatheGeometry([new THREE.Vector2(rt * 0.965, H1), new THREE.Vector2(rb * 0.965, H0 + 0.01)], 32), mtx(0, 0, 0), ZINC2, MET);
    T(new THREE.CylinderGeometry(rb * 0.97, rb * 0.97, 0.008, 32), mtx(0, H0 + 0.012, 0), ZINC2, MET);
    T(new THREE.TorusGeometry(rb + 0.002, 0.006, 6, 32), mtx(0, H0 + 0.003, 0, Math.PI / 2), ZINC2, MET);
    T(new THREE.TorusGeometry(rt + 0.003, 0.0075, 8, 36), mtx(0, H1, 0, Math.PI / 2), 0xbfc5c9, MET);
    for (const y of [-0.05, 0.045]) { const r = rb + (rt - rb) * (y - H0) / (H1 - H0); T(new THREE.TorusGeometry(r + 0.0015, 0.004, 6, 36), mtx(0, y, 0, Math.PI / 2), ZINC, MET); }
    T(new THREE.BoxGeometry(0.006, H1 - H0 - 0.01, 0.004), mtx(0, 0.005, -0.114, 0.11, 0, 0), ZINC2, MET);
    for (const sx of [-1, 1]) {
      T(new RoundedBoxGeometry(0.012, 0.04, 0.03, 1, 0.004), mtx(sx * 0.131, 0.09, 0, 0, 0, -sx * 0.11), ZINC, MET);
      for (const dy of [-0.012, 0.01]) T(new THREE.SphereGeometry(0.0035, 8, 6), mtx(sx * 0.138, 0.09 + dy, 0), 0xd5dade, CHR);
      T(new THREE.TorusGeometry(0.006, 0.0022, 6, 12), mtx(sx * 0.14, 0.1, 0, 0, Math.PI / 2, 0), WIRE, MET);
    }
    const arc = new THREE.CatmullRomCurve3([[-0.14, 0.1], [-0.13, 0.19], [-0.07, 0.25], [0, 0.262], [0.07, 0.25], [0.13, 0.19], [0.14, 0.1]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
    T(new THREE.TubeGeometry(arc, 40, 0.0032, 6), mtx(0, 0, 0), WIRE, MET);
    T(new THREE.CylinderGeometry(0.0115, 0.0115, 0.075, 14), mtx(0, 0.262, 0, 0, 0, Math.PI / 2), WOOD, FIBER);
    for (const sx of [-1, 1]) T(new THREE.TorusGeometry(0.0108, 0.0022, 6, 14), mtx(sx * 0.037, 0.262, 0, 0, Math.PI / 2, 0), 0x6a5030, FIBER);
    /* la luz líquida, un poco por debajo del borde, con menisco y burbujas */
    T(new THREE.CircleGeometry(rt * 0.95, 32), mtx(0, 0.098, 0, -Math.PI / 2), GLW(0x7fd8ff, 1.3), 0);
    T(new THREE.TorusGeometry(rt * 0.94, 0.004, 6, 32), mtx(0, 0.099, 0, Math.PI / 2), GLW(0xcff2ff, 1.5), 0);
    for (let i = 0; i < 6; i++) { const a = i * 2.2, r = 0.025 + (i % 3) * 0.03; T(new THREE.SphereGeometry(0.004 + (i % 2) * 0.003, 8, 6), mtx(Math.cos(a) * r, 0.1, Math.sin(a) * r), GLW(0xe8fbff, 2), 0); }
  }
  /* Huevo del Gigante de Libros: cáscara mate con pintas, rajada; por la grieta asoman hojas y una luz cálida, y lo cruza la cinta de un señalador */
  else if (t === 'libros') bookEggParts(P, 1);
  else B(0, 0, 0, 0.15, 0.15, 0.15, 0x888888);
}

/* huevo del Gigante de Libros, en cualquier tamaño (s = 1: en la mano; s ≈ 4.6: puesto en el piso) */
function bookEggParts(P, s) {
  const T = (geo, m, c, k) => P.push([geo, new THREE.Matrix4().makeScale(s, s, s).multiply(m), c, k]);
  const R = 0.12, SY = 1.32, SHELL = 0xe7dcc4, SPECK = 0xa8957a;
  T(new THREE.SphereGeometry(R, 32, 24), mtx(0, 0, 0, 0, 0, 0, 1, SY, 1), SHELL, RUB);
  const surf = (a, y) => { const k = Math.sqrt(Math.max(0, 1 - (y / (R * SY)) ** 2)) * R; return new THREE.Vector3(Math.cos(a) * k, y, Math.sin(a) * k); };
  for (let i = 0; i < 26; i++) { const a = i * 2.39996, y = ((i * 37) % 23 / 23 - 0.5) * R * SY * 1.6, p = surf(a, y), n = p.clone().setY(p.y / (SY * SY)).normalize(); T(new THREE.CircleGeometry(0.0035 + (i % 4) * 0.0015, 8), new THREE.Matrix4().compose(p.addScaledVector(n, 0.0006), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n), new THREE.Vector3(1, 1, 1)), SPECK, RUB); }
  /* la grieta: un zigzag alrededor, oscuro por fuera y con luz cálida por dentro */
  const crack = [];
  for (let i = 0; i <= 24; i++) crack.push(surf(i / 24 * Math.PI * 2, 0.012 + (i % 2 ? 0.014 : -0.012) + Math.sin(i * 1.7) * 0.004));
  /* la grieta es una línea quebrada continua: un tubo oscuro y, apenas por fuera, un hilo de luz */
  const path = (k) => { const cp = new THREE.CurvePath(); for (let i = 1; i < crack.length; i++) cp.add(new THREE.LineCurve3(crack[i - 1].clone().multiplyScalar(k), crack[i].clone().multiplyScalar(k))); return cp; };
  T(new THREE.TubeGeometry(path(1.004), 96, 0.0026, 5, true), mtx(0, 0, 0), 0x3a2c1e, RUB);
  T(new THREE.TubeGeometry(path(1.016), 96, 0.0011, 4, true), mtx(0, 0, 0), GLW(0xffc56a, 1.2), 0);
  /* hojas que asoman por la grieta */
  for (const [a, tilt] of [[0.6, 0.3], [2.3, -0.2], [3.9, 0.25], [5.2, -0.3]]) { const p = surf(a, 0.014), out = p.clone().setY(0).normalize(); T(new THREE.BoxGeometry(0.03, 0.0012, 0.02), new THREE.Matrix4().compose(p.addScaledVector(out, 0.006), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, -a, 0.15)), new THREE.Vector3(1, 1, 1)), 0xf3ead6, FIBER); }
  /* cinta de señalador roja: pasa por arriba y cae por un costado */
  const tr = [];
  for (let i = 0; i <= 16; i++) { const a = -Math.PI * 0.45 + i / 16 * Math.PI * 0.9, y = Math.cos(a) * R * SY * 1.012, z = Math.sin(a) * R * 1.012; tr.push(new THREE.Vector3(0.018, y, z)); }
  for (let i = 0; i < 4; i++) tr.push(new THREE.Vector3(0.018 + i * 0.002, tr[tr.length - 1].y - 0.025, R * 1.012 * Math.sin(Math.PI * 0.45) + 0.004 + i * 0.002));
  for (let i = 1; i < tr.length; i++) { const a = tr[i - 1], b = tr[i], d = b.clone().sub(a), L = d.length(); T(new THREE.BoxGeometry(0.014, L * 1.08, 0.0016), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), 0x8a1c24, FIBER); }
}
/* ---------- Gigante de Libros: una criatura hecha de libros apilados (diseño propio) ---------- */
/* tapas de tela o de cuero en tonos de biblioteca vieja */
const BOOK_COLS = [0x2f5a5e, 0x6a2a26, 0x4a3666, 0x2b4a36, 0x23324c, 0x7a4426, 0x3e4a56, 0x1d1f24, 0x5a2a40, 0x35566e, 0x6b5a3a, 0x503024];
function bookRng(seed) { let x = seed | 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; }
/* un libro tapa dura: dos tapas, lomo, bloque de hojas y, a veces, filetes dorados en el lomo */
function pushBook(P, base, w, h, d, c, R) {
  const leather = R() < 0.3, cover = leather ? RUB : FIBER, page = [0xd6c6a0, 0xcdbb92, 0xdccfae][Math.floor(R() * 3)];
  const put = (m, col, k) => P.push([BOXG, base.clone().multiply(m), col, k]);
  for (const sy of [-1, 1]) put(mtx(0.004, sy * (h / 2 - 0.008), 0, 0, 0, 0, w, 0.016, d), c, cover);
  put(mtx(-w / 2 + 0.005, 0, 0, 0, 0, 0, 0.016, h, d - 0.004), new THREE.Color(c).multiplyScalar(0.82).getHex(), cover);
  put(mtx(0.01, 0, 0, 0, 0, 0, w - 0.034, h - 0.03, d - 0.034), page, FIBER);
  if (R() < 0.45) for (const f of [-0.27, 0.27]) put(mtx(-w / 2 - 0.0035, f * h, 0, 0, 0, 0, 0.004, 0.012, d * 0.96), 0xc9a45a, ALLOY);
}
/* llena la cáscara de una forma (elipsoide) con libros acostados */
function bookShell(P, cx, cy, cz, rx, ry, rz, R, opt = {}) {
  const sx = opt.sx || 0.5, sy = opt.sy || 0.17, sz = opt.sz || 0.4;
  for (let y = -ry; y <= ry; y += sy) for (let x = -rx; x <= rx + 1e-6; x += sx) for (let z = -rz; z <= rz + 1e-6; z += sz) {
    const jx = x + (R() - 0.5) * 0.12, jz = z + (R() - 0.5) * 0.1, k = (jx / rx) ** 2 + (y / ry) ** 2 + (jz / rz) ** 2;
    if (k > 1.05 || k < (opt.inner ?? 0.45)) continue;
    const w = 0.42 + R() * 0.2, h = 0.11 + R() * 0.08, d = 0.3 + R() * 0.12, yaw = Math.atan2(jx, jz) + Math.PI / 2 + (R() - 0.5) * 0.7, tilt = (R() - 0.5) * 0.22;
    const base = new THREE.Matrix4().compose(new THREE.Vector3(cx + jx, cy + y, cz + jz), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.6)), new THREE.Vector3(1, 1, 1));
    pushBook(P, base, w, h, d, BOOK_COLS[Math.floor(R() * BOOK_COLS.length)], R);
  }
}
/* el gigante: piernas, cuerpo, brazos y cabeza; cada parte gira desde su articulación */
const giantGeo = new Map();
export function makeBookGiant(seed = 7) {
  const R = bookRng(seed * 7919 + 13), G = new THREE.Group(), parts = {};
  const cache = giantGeo.get(seed) || new Map(); giantGeo.set(seed, cache);
  const part = (name, px, py, pz, fill) => { let geo = cache.get(name); if (!geo) { const P = []; fill(P); geo = mergeTagged(P); geo.userData.shared = true; cache.set(name, geo); } const m = new THREE.Mesh(geo, M.weapon); m.castShadow = true; m.receiveShadow = true; const g = new THREE.Group(); g.position.set(px, py, pz); g.add(m); G.add(g); parts[name] = g; return g; };
  for (const sx of [-1, 1]) part(sx < 0 ? 'legL' : 'legR', sx * 0.62, 3.0, 0, (P) => bookShell(P, 0, -1.5, 0, 0.55, 1.5, 0.55, R));
  part('body', 0, 3.0, 0, (P) => {
    bookShell(P, 0, 1.35, 0, 1.35, 1.4, 0.8, R); bookShell(P, 0, 3.35, 0.05, 0.78, 0.72, 0.72, R, { inner: 0.2 });
    /* ojos: dos lámparas de lectura de bronce con la lamparita encendida */
    for (const sx of [-1, 1]) {
      P.push([new THREE.CylinderGeometry(0.1, 0.2, 0.2, 20, 1, true), mtx(sx * 0.3, 3.45, 0.68, Math.PI / 2), 0xa8843f, ALLOY]);
      P.push([new THREE.TorusGeometry(0.2, 0.014, 6, 24), mtx(sx * 0.3, 3.45, 0.78), 0x7a5e2c, ALLOY]);
      P.push([new THREE.SphereGeometry(0.11, 14, 10), mtx(sx * 0.3, 3.45, 0.7), GLW(0xffd08a, 1.3), 0]);
    }
  });
  for (const sx of [-1, 1]) part(sx < 0 ? 'armL' : 'armR', sx * 1.55, 5.25, 0, (P) => { bookShell(P, sx * 0.1, -1.2, 0, 0.45, 1.3, 0.45, R); bookShell(P, sx * 0.15, -2.55, 0.05, 0.42, 0.3, 0.42, R, { inner: 0.1 }); });
  /* libros abiertos que vuelan alrededor de la cabeza, con las hojas en abanico */
  const orbit = new THREE.Group(); orbit.position.set(0, 6.6, 0); G.add(orbit); parts.orbit = orbit;
  let OB = cache.get('orbit');
  if (!OB) { OB = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2, r = 1.7 + R() * 0.5, y = (R() - 0.5) * 1.2, c = BOOK_COLS[i % BOOK_COLS.length];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, -a, 0)), new THREE.Vector3(1, 1, 1));
    for (const sd of [-1, 1]) {
      OB.push([BOXG, m.clone().multiply(mtx(sd * 0.13, 0, 0, 0, 0, sd * 0.32, 0.27, 0.014, 0.36)), c, FIBER]);
      for (let k = 0; k < 4; k++) OB.push([BOXG, m.clone().multiply(mtx(sd * (0.125 - k * 0.004), 0.012 + k * 0.006, 0, 0, 0, sd * (0.32 - k * 0.07), 0.25, 0.004, 0.34)), k % 2 ? 0xf3ead6 : 0xe9dcc0, FIBER]);
    }
    OB.push([BOXG, m.clone().multiply(mtx(0, -0.004, 0, 0, 0, 0, 0.03, 0.02, 0.36)), new THREE.Color(c).multiplyScalar(0.8).getHex(), FIBER]);
  }
  OB = mergeTagged(OB); OB.userData.shared = true; cache.set('orbit', OB); }
  const om = new THREE.Mesh(OB, M.weapon); om.castShadow = true; orbit.add(om);
  G.userData.parts = parts;
  return G;
}
/* el encierro: columnas de libros apilados alrededor de quien atrapó el gigante (una sola malla, compartida) */
let bookPileGeo = null;
export function makeBookPile() {
  if (!bookPileGeo) {
    const P = [], R = bookRng(4242);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, n = 7 + Math.floor(R() * 4);
      let y = 0;
      for (let k = 0; k < n; k++) {
        const w = 0.4 + R() * 0.16, h = 0.1 + R() * 0.07, d = 0.28 + R() * 0.1, yaw = -a + (R() - 0.5) * 0.5;
        const base = new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 0.98, y + h / 2, Math.sin(a) * 0.98), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 0.06, yaw, (R() - 0.5) * 0.06)), new THREE.Vector3(1, 1, 1));
        pushBook(P, base, w, h, d, BOOK_COLS[Math.floor(R() * BOOK_COLS.length)], R); y += h;
      }
    }
    bookPileGeo = mergeTagged(P); bookPileGeo.computeBoundingSphere(); bookPileGeo.userData.shared = true;
  }
  const m = new THREE.Mesh(bookPileGeo, M.weapon); m.castShadow = m.receiveShadow = true;
  return m;
}
/* el huevo puesto en el piso: el mismo de la mano, en grande */
let eggGeo = null;
export function makeBookEgg() {
  if (!eggGeo) { const P = []; bookEggParts(P, 4.6); eggGeo = mergeTagged(P); eggGeo.userData.shared = true; }
  const g = new THREE.Group(), m = new THREE.Mesh(eggGeo, M.weapon);
  m.position.y = 0.12 * 1.32 * 4.6; m.castShadow = m.receiveShadow = true; g.add(m); g.userData.shell = m;
  return g;
}
/* ---------- aparatos con aspecto realista: se llevan con las dos manos y apuntan hacia adelante (+Z) ----------
   Cada pieza dice de qué material es: goma, plástico, cromo, metal, vidrio o pintura. Lo que hacen no cambia: no lastiman. */
export const DEVICES = new Set(['hielo', 'vallas', 'portal', 'garfio', 'soplador', 'burbujas', 'aspiradora', 'linterna', 'teletransporte', 'lunar', ...NUEVOS_DEV]);
export const isDevice = (it) => !!(it && it.kind === 'g' && DEVICES.has(it.type));
export const DEVICE_TIP = { hielo: [0, 0.025, 0.37], vallas: [0, 0.035, 0.27], portal: [0, 0.035, 0.22], garfio: [0, 0.035, 0.38], soplador: [0, 0.05, 0.43], burbujas: [0, 0.035, 0.2], aspiradora: [0, 0.05, 0.3], linterna: [0, -0.015, 0.21], teletransporte: [0, 0.035, 0.18], lunar: [0, -0.03, 0.52], ...NUEVOS_TIP };
const RUB = 10, PLA = 11, CHR = 12, MET = 13, GLS = 14, PNT = 15, FIBER = 16, ALLOY = 17;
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
  if (NUEVOS_DEV.has(t)) { const g = mergeTagged(nuevasPartes(t)); g.computeBoundingSphere(); devCache.set(t, g); return g; }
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
    // Soplador de sobremesa con depósito desmontable y rueda de aros.
    const teal=0x167e86, rim=0xd39339, cream=0xe8ddc2;
    const colors=[0xc65242,0xdb9337,0xe6c95a,0x52a67d,0x5294c6,0x956da0];
    RB(0,.035,0,.109,.109,.232,teal,PNT,.042);
    RB(0,.031,0,.112,.032,.207,cream,PLA,.014);
    CZ(0,.035,-.118,.049,.047,.022,GR,RUB,26);
    CZ(0,.035,-.131,.038,.038,.008,K,RUB,24);
    for(let i=-3;i<=3;i++) P.push([BOXG,mtx(0,.035+i*.009,-.136,0,0,0,.071-i*i*.0033,.003,.004),GM,MET]);
    for(const sign of [-1,1]) {
      CX(sign*.056,.035,.016,.021,.009,rim,MET,22);
      CX(sign*.061,.035,.016,.015,.005,teal,PNT,22);
      CX(sign*.065,.035,.016,.006,.003,CH,CHR,12);
      for(let i=0;i<4;i++) P.push([BOXG,mtx(sign*.054,.056,-.029-i*.014,0,0,0,.004,.013,.006),K,RUB]);
    }
    CY(0,.093,-.02,.026,.015,GM,MET,22);
    CY(0,.104,-.02,.02,.009,rim,RUB,22);
    CY(0,-.024,.072,.04,.019,K,RUB,24);
    CY(0,-.037,.072,.042,.012,rim,MET,24);
    CY(0,-.073,.072,.039,.062,0x60bcbe,GLS,24);
    CY(0,-.106,.072,.038,.009,GR,RUB,24);
    for(let i=0;i<5;i++) P.push([BOXG,mtx(0,-.052-i*.009,.111,0,0,0,i%2?.01:.018,.002,.002),cream,PLA]);
    CZ(0,.035,.122,.052,.049,.026,GM,MET,28);
    CZ(0,.035,.141,.054,.054,.012,teal,PNT,28);
    CZ(0,.035,.148,.048,.048,.008,K,RUB,28);
    for(let i=0;i<9;i++) P.push([BOXG,mtx(0,.035,.153,0,0,i*Math.PI/9,.093,.003,.004),AL,MET]);
    CZ(0,.035,.172,.012,.016,.041,AL,CHR,20);
    TZ(0,.035,.183,.067,.004,teal,PNT,32);
    for(let i=0;i<6;i++) {
      const a=i*Math.PI/3, x=Math.cos(a), y=Math.sin(a);
      SEG(V(x*.009,.035+y*.009,.181),V(x*.03,.035+y*.03,.181),.0045,AL,MET);
      TZ(x*.047,.035+y*.047,.183,.018,.004,colors[i],PLA,20);
    }
    CZ(0,.035,.194,.011,.011,.01,rim,MET,16);
    for(const [x,y,z,r] of [[.027,.119,.175,.021],[-.041,.098,.203,.014],[.007,.148,.221,.011]]) {
      SP(x,y,z,r,0x8bc6cc,GLS);
      SP(x-r*.38,y+r*.48,z+r*.73,r*.19,0xeefaff,GLS);
    }
    // Asa redondeada, sin gatillo.
    RB(0,-.069,-.044,.045,.132,.064,GR,RUB,.019,.15);
    RB(0,-.132,-.053,.052,.014,.068,teal,PNT,.006,.15);
    for(let i=0;i<4;i++) RB(0,-.04-i*.022,-.008-i*.0035,.039,.009,.012,K,RUB,.003,.15);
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
    // Perfiles de revolución abiertos. El reflector mira hacia +Z y
    // permanece visible detrás del bisel en la mano y sobre el suelo.
    const y = -.015, graphite = 0x343c43, amber = 0xe59728;
    const lathe = (profile, color, tag, segments = 32) => {
      const ring = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segments);
      P.push([ring, mtx(0, y, 0, Math.PI / 2), color, tag]);
    };
    CZ(0, y, .027, .024, .024, .184, graphite, MET, 24);
    CZ(0, y, .009, .025, .025, .117, K, RUB, 24);
    for (let i = 0; i < 22; i++) {
      const a = i * Math.PI / 11;
      P.push([BOXG, mtx(.025*Math.cos(a), y+.025*Math.sin(a), .009, 0, 0, a, .0025, .0036, .102), GR, RUB]);
    }
    CZ(0, y, -.063, .028, .026, .025, GR, RUB, 24);
    CZ(0, y, -.078, .019, .018, .009, K, RUB, 20);
    TZ(0, y, -.051, .0245, .0024, amber, PNT);
    CZ(0, y, .091, .027, .027, .041, 0x56616b, MET, 28);
    CY(0, y+.026, .092, .012, .007, GM, MET, 20);
    CY(0, y+.031, .092, .009, .004, amber, RUB, 20);
    RB(.025, y, -.016, .004, .009, .081, AL, CHR, .002);
    lathe([[.023,.107],[.028,.115],[.038,.139],[.05,.157],[.052,.17],[.052,.196],[.049,.2]], graphite, MET);
    for (let i = 0; i < 4; i++) {
      const h = .123 + i*.008, r = .034 + i*.004;
      lathe([[r-.006,h],[r,h],[r,h+.004],[r-.005,h+.005]], GM, MET, 28);
    }
    TZ(0, y, .164, .051, .0025, amber, PNT, 32);
    lathe([[.049,.177],[.055,.179],[.055,.204],[.053,.21],[.046,.21],[.044,.207],[.044,.195]], K, RUB);
    lathe([[.044,.205],[.043,.206],[.04,.206],[.04,.2]], CH, CHR);
    lathe([[.04,.202],[.04,.199],[.038,.197],[.037,.195]], 0x76abc3, GLS);
    lathe([[.038,.195],[.032,.182],[.025,.172],[.017,.165],[.008,.161]], 0xbed1d8, CHR, 40);
    CZ(0, y, .159, .011, .011, .006, GM, MET, 20);
    CZ(0, y, .163, .0075, .0075, .003, GLW(0xffe189, 1.7), 0, 24);
    SP(0, y, .165, .006, 0xfff9db, GLS, 1, 1, .65);
    for (let i = 0; i < 14; i++) {
      const a = Math.PI * i / 7;
      P.push([BOXG, mtx(.055*Math.cos(a), y+.055*Math.sin(a), .192, 0, 0, a, .003, .007, .022), GR, RUB]);
    }
  } else if (t === 'teletransporte') {
    const DK = 0x2a2d38, VI = GLW(0xc08aff, 2.2);
    RB(0, 0.035, 0.02, 0.06, 0.075, 0.2, DK, PNT, 0.02);
    P.push([new THREE.OctahedronGeometry(0.024, 0), mtx(0, 0.035, 0.155, 0, 0.6, 0, 1, 1, 1.6), VI, 0]);
    for (let i = 0; i < 3; i++) TZ(0, 0.035, 0.13 + i * 0.022, 0.03, 0.004, CH, CHR);
    CY(0.02, 0.095, -0.04, 0.004, 0.06, CH, CHR, 8); SP(0.02, 0.127, -0.04, 0.008, VI, 0);
    RB(0, 0.073, 0.0, 0.04, 0.004, 0.07, 0x0d1a20, GLS, 0.002); RB(0, 0.0755, 0.0, 0.03, 0.002, 0.05, GLW(0xc08aff, 1.0), PLA, 0.001);
    grip(-0.04);
  }
  else if (t === 'lunar') {
    /* Rayo Lunar: báculo de titanio con funda de cuero, cuna de plata en medialuna y una piedra lunar con cráteres */
    const TI = 0xb7bdc4, SILV = 0xdfe3e8, LEATH = 0x3b2a22, STONE = 0xd9dde5, CRAT = 0xa7adbb, GEM = GLW(0xbfe2ff, 1.4);
    CZ(0, -0.03, 0.1, 0.0125, 0.0145, 0.62, TI, MET, 18);
    for (let i = 0; i < 14; i++) TZ(0, -0.03, -0.17 + i * 0.0105, 0.0158, 0.0034, i % 2 ? LEATH : 0x4a352a, RUB, 16);
    for (const z of [-0.183, -0.02]) CZ(0, -0.03, z, 0.0175, 0.0175, 0.01, SILV, CHR, 18);
    CZ(0, -0.03, -0.215, 0.019, 0.013, 0.04, TI, MET, 18); SP(0, -0.03, -0.238, 0.0125, SILV, CHR);
    for (let i = 0; i < 5; i++) TZ(0, -0.03, 0.05 + i * 0.012, 0.0142, 0.0016, 0x8a9098, MET, 16);
    /* cuello y cuna: un aro de plata abierto como una luna creciente que abraza la piedra */
    CZ(0, -0.03, 0.42, 0.0105, 0.018, 0.05, SILV, CHR, 18);
    TZ(0, -0.03, 0.445, 0.02, 0.004, SILV, CHR, 20);
    P.push([new THREE.TorusGeometry(0.072, 0.0085, 10, 40, Math.PI * 1.25), mtx(0, -0.03, 0.525, 0, Math.PI / 2, -Math.PI * 0.125 - Math.PI / 2), SILV, CHR]);
    P.push([new THREE.TorusGeometry(0.064, 0.0028, 6, 36, Math.PI * 1.1), mtx(0, -0.03, 0.525, 0, Math.PI / 2, -Math.PI * 0.05 - Math.PI / 2), 0x9aa0a8, MET]);
    for (const a of [-0.85, 0, 0.85]) { const y = -0.03 + Math.sin(a - Math.PI / 2) * 0.072, z = 0.525 + Math.cos(a - Math.PI / 2) * 0.072; SP(0, y, z, 0.0065, GEM, 0); TZ(0, y, z, 0.0075, 0.0018, SILV, CHR, 12); }
    /* la piedra lunar: esfera pulida con cráteres poco profundos */
    SP(0, -0.03, 0.525, 0.055, STONE, GLS);
    for (const [x, y, r] of [[0.022, 0.014, 0.013], [-0.024, -0.01, 0.01], [0.006, -0.032, 0.008], [-0.012, 0.03, 0.007], [0.034, -0.02, 0.006], [-0.034, 0.018, 0.005]]) {
      const zz = Math.sqrt(Math.max(0, 0.055 ** 2 - x * x - y * y));
      P.push([new THREE.TorusGeometry(r, r * 0.22, 6, 16), new THREE.Matrix4().compose(new THREE.Vector3(x, -0.03 + y, 0.525 + zz - 0.0015), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x, y, zz).normalize()), new THREE.Vector3(1, 1, 1)), CRAT, GLS]);
      P.push([new THREE.CircleGeometry(r * 0.85, 14), new THREE.Matrix4().compose(new THREE.Vector3(x * 0.985, -0.03 + y * 0.985, 0.525 + zz * 0.985), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(x, y, zz).normalize()), new THREE.Vector3(1, 1, 1)), 0xc3c8d3, GLS]);
    }
    /* rayos: agujas finas de plata que salen de la cuna, con la punta encendida */
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + 0.2, L = k % 2 ? 0.05 : 0.085, d = 0.08 + L / 2;
      P.push([new THREE.ConeGeometry(0.0032, L, 6), mtx(Math.cos(a) * d, -0.03 + Math.sin(a) * d, 0.51, 0, 0, a - Math.PI / 2), SILV, CHR]);
      SP(Math.cos(a) * (d + L / 2), -0.03 + Math.sin(a) * (d + L / 2), 0.51, 0.0035, GLW(0xdfeeff, 1.6), 0);
    }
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
function chestMerge(parts) {
  const geo = mergeColored(parts);
  const metal = new Float32Array(geo.attributes.position.count);
  let from = 0;
  for (const [piece, , , hardware] of parts) {
    const count = piece.index?.count ?? piece.attributes.position.count;
    if (hardware) metal.fill(1, from, from + count);
    from += count;
  }
  geo.setAttribute('chestMetal', new THREE.BufferAttribute(metal, 1));
  worldUV(geo, 1.6);
  return geo;
}
function hollowChest(width, depth, color, trim, wooden) {
  const pieces = [];
  const box = (x,y,z,w,h,d,t,metal) => pieces.push([BOXG, mtx(x,y,z,0,0,0,w,h,d), t, metal]);
  const lining = new THREE.Color(color).multiplyScalar(0.48);
  box(0,.044,0,width-.03,.085,depth-.035,lining);
  const rows = wooden ? 3 : 1, sideThickness = .047;
  for (const sign of [-1,1]) {
    for (let i = 0; i < rows; i++) {
      const step = .445 / rows, y = .076 + (i+.5)*step;
      const tint = new THREE.Color(color).multiplyScalar(wooden ? .79 + .22*h1(i + 19 + sign) : 1);
      box(0,y,sign*(depth-sideThickness)/2,width,step-.003,sideThickness,tint);
      box(sign*(width-sideThickness)/2,y,0,sideThickness,step-.003,depth-2*sideThickness,tint);
    }
    box(0,.50,sign*(depth-.021)/2,width,.031,.037,trim,true);
    box(sign*(width-.021)/2,.50,0,.037,.031,depth-.052,trim,true);
    box(0,.032,sign*(depth-.025)/2,width+.018,.043,.049,trim,true);
    box(sign*(width-.025)/2,.032,0,.049,.043,depth-.047,trim,true);
  }
  return pieces;
}
function chestLidPanel(radius, height, thickness, width) {
  const points = [];
  for (let i = 0; i <= 12; i++) {
    const a = i * Math.PI / 12;
    points.push(new THREE.Vector2(Math.cos(a)*radius, Math.sin(a)*height));
  }
  if (thickness) for (let i = 12; i >= 0; i--) {
    const a = i * Math.PI / 12;
    points.push(new THREE.Vector2(Math.cos(a)*(radius-thickness), Math.sin(a)*(height-thickness)));
  }
  return new THREE.ExtrudeGeometry(new THREE.Shape(points), { depth: width, bevelEnabled: false });
}
export function chestGeos(tier = 0, detailed = true) {
  const ck = (detailed ? 'chest' : 'chest-far') + tier;
  if (geoCache.has(ck)) return geoCache.get(ck);
  if (!detailed) {
    const body = [0xd4c4b0,0xded4c8,0xd9c4a3,0xe1be67,0xe0ecee,0x2a1c20,0x1a1822][tier];
    const trim = [0x645b50,0xa8b3b5,0xbd9e48,0x957231,0xdbedef,0xff3150,0xd4a640][tier];
    const curve = (r,w) => new THREE.CylinderGeometry(r,r,w,9,1,false,0,Math.PI);
    const result = {
      base: chestMerge([
        [BOXG,mtx(0,.26,0,0,0,0,.95,.52,.62),body],
        ...[-.353,.353].map(x => [BOXG,mtx(x,.26,0,0,0,0,.06,.52,.644),trim,true]),
      ]),
      lid: chestMerge([
        [curve(.31,.95),mtx(0,0,.31,0,0,Math.PI/2,.55,1,1),body],
        ...[-.353,.353].map(x => [curve(.323,.06),mtx(x,0,.31,0,0,Math.PI/2,.57,1,1),trim,true]),
      ]),
    };
    geoCache.set(ck,result);
    return result;
  }
  if (tier >= 5) { const r = specialChest(tier); geoCache.set(ck, r); return r; }
  const band = [0x71675b, 0xc0c9c8, 0xb99b4f, 0x926b28, 0xcadfe1][tier];
  const bodyColor = [0xe0d0bd, 0xe4ddd1, 0xe2ceaa, 0xe8c66d, 0xe1edef][tier];
  const gold = tier >= 3 ? 0xffe2aa : 0xc6a258;
  const pieces = hollowChest(.95,.62,bodyColor,band,tier < 3);
  const lidParts = [];
  const shell = chestLidPanel(.31,.171,.025,.95);
  const cap = chestLidPanel(.292,.157,0,.028);
  lidParts.push([shell, mtx(-.475,0,.31,0,Math.PI/2), bodyColor]);
  for (const x of [-.445,.415]) lidParts.push([cap, mtx(x,0,.31,0,Math.PI/2), bodyColor]);
  for (const x of [-.353,.353]) {
    for (const side of [-1, 1])
      pieces.push([BOXG, mtx(x,.265,side*.318,0,0,0,.052,.45,.034), band, true]);
    const saddle = chestLidPanel(.322,.186,.019,.059);
    lidParts.push([saddle, mtx(x-.0295,0,.31,0,Math.PI/2), band, true]);
    for (const y of [.105,.286,.465]) {
      const rivet = new THREE.CylinderGeometry(.011,.013,.009,8);
      pieces.push([rivet, mtx(x,y,.337,Math.PI/2), 0xa7a395, true]);
    }
    const hinge = new THREE.CylinderGeometry(.023,.023,.142,12);
    pieces.push([hinge, mtx(x,.512,-.322,0,0,Math.PI/2), band, true]);
    lidParts.push([BOXG, mtx(x,.016,.018,0,0,0,.081,.033,.074), band, true]);
  }
  pieces.push([new RoundedBoxGeometry(.111,.126,.030,1,.009), mtx(0,.435,.325), gold, true]);
  pieces.push([new THREE.CylinderGeometry(.019,.019,.012,12), mtx(0,.446,.345,Math.PI/2), 0x312721, true]);
  pieces.push([BOXG, mtx(0,.427,.346,0,0,0,.017,.031,.009), 0x312721, true]);
  lidParts.push([new RoundedBoxGeometry(.069,.064,.024,1,.005), mtx(0,.008,.631), gold, true]);
  const base = chestMerge(pieces), lid = chestMerge(lidParts);
  const r = { base, lid }; geoCache.set(ck, r); return r;
}

/* cofre SECRETO (5) y cofre ??? (6) */
function specialChest(tier) {
  const dark = tier === 5 ? 0x2a1c20 : 0x1a1822, gold = 0xd4a640;
  const bandC = (i) => (tier === 5 ? GLW(0xff1a3c, 2.2) : GLW(RAINBOW[(i * 2) % RAINBOW.length], 2.4));
  const parts = [
    ...hollowChest(.98,.64,dark,gold,false),
    ...[-.38,-.13,.13,.38].flatMap((x,i) => [-1,1].map(side => [BOXG, mtx(x,.27,side*.323,0,0,0,.035,.47,.02),bandC(i)])),
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [BOXG, mtx(sx * 0.48, 0.27, sz * 0.31, 0, 0, 0, 0.07, 0.54, 0.07), gold,true]),
    [new RoundedBoxGeometry(.16,.18,.034,1,.01), mtx(0,.42,.325), gold,true],
    [new THREE.SphereGeometry(0.04, 12, 8), mtx(0, 0.42, 0.345), tier === 5 ? GLW(0xff1a3c, 3) : GLW(0xffffff, 2.5)],
  ];
  if (tier === 6) {
    const q = [[-0.06, 0.32], [-0.06, 0.38], [0.0, 0.42], [0.07, 0.38], [0.07, 0.32], [0.0, 0.26], [0.0, 0.2]];
    for (let i = 0; i < q.length - 1; i++) { const a = new THREE.Vector3(q[i][0] * 1.6, q[i][1] - 0.02, 0.335), b = new THREE.Vector3(q[i + 1][0] * 1.6, q[i + 1][1] - 0.02, 0.335), d = b.clone().sub(a), L = d.length(); parts.push([new THREE.CylinderGeometry(0.012, 0.012, L, 6), new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), GLW(0xffffff, 2.6)]); }
    parts.push([new THREE.SphereGeometry(0.016, 8, 6), mtx(0, 0.1, 0.335), GLW(0xffffff, 2.6)]);
  }
  const base = chestMerge(parts);
  const lid = chestMerge([
    [chestLidPanel(.32,.175,.034,.98), mtx(-.49,0,.31,0,Math.PI/2), dark],
    ...[-.38,-.13,.13,.38].map((x,i) => [chestLidPanel(.329,.185,.016,.035), mtx(x-.0175,0,.31,0,Math.PI/2), bandC(i+1)]),
    ...[-.505,.465].map(x => [chestLidPanel(.335,.191,0,.04), mtx(x,0,.31,0,Math.PI/2), gold,true]),
  ]);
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
    const obj = sp.obj || (sp.mat ? new THREE.Mesh(itemGeo(sp.item), sp.mat) : itemMesh(sp.item));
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
  const R = H.root.userData.rig;
  if (R) { for (const m of [...R.main, ...R.ao, ...R.shadow]) m.geometry.dispose(); for (const g of R.geo || []) g.dispose(); R.geo = null; H.root.userData.rig = null; }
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
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
  const ctx = cv.getContext('2d');
  const paint = (logo) => {
    ctx.fillStyle='#e3d9c3'; ctx.fillRect(0,0,1024,1024);
    for (const [y,h,c] of [[0,40,'#675341'],[984,40,'#675341'],[147,24,'#bb4029'],[857,24,'#bb4029'],[176,10,'#dfa327'],[842,10,'#dfa327']]) {
      ctx.fillStyle=c; ctx.fillRect(0,y,1024,h);
    }
    if (logo) {
      for (const [u,rot] of [[512,Math.PI/2],[0,-Math.PI/2],[1024,-Math.PI/2],[768,0]]) {
        ctx.save(); ctx.translate(u,512); ctx.rotate(rot);
        const top=rot===0;
        ctx.drawImage(logo,top ? -108 : -125,top ? -40 : -107,top ? 216 : 250,top ? 80 : 214);
        ctx.restore();
      }
    }
    // Sombreado de las uniones longitudinales y cintas de refuerzo.
    const width=1024/24;
    for (let i=0;i<24;i++) {
      const u=i*width, band=ctx.createLinearGradient(u,0,u+width,0);
      for (const [t,alpha] of [[0,.29],[.12,.06],[.57,0],[.93,.09],[1,.27]])
        band.addColorStop(t,'rgba(54,41,24,'+alpha+')');
      ctx.fillStyle=band; ctx.fillRect(u,0,width,1024);
      ctx.fillStyle='rgba(82,69,56,.3)'; ctx.fillRect(u,0,1,1024);
      ctx.fillStyle='rgba(255,246,224,.53)';
      for (let v=0;v<1024;v+=5) ctx.fillRect(u+1,v,1,3);
    }
    for (let v=64;v<1024;v+=64) {
      ctx.fillStyle='rgba(50,43,33,.17)'; ctx.fillRect(0,v,1024,1);
    }
    for (const v of [128,236,360,664,788,896]) {
      ctx.fillStyle='#54483a'; ctx.fillRect(0,v-2,1024,4);
      ctx.fillStyle='#bcb099'; ctx.fillRect(0,v-1,1024,2);
      for (let i=0;i<24;i++) {
        ctx.fillStyle='#675a4c'; ctx.fillRect(i*width-2,v-3,5,6);
        ctx.fillStyle='#c7bda7'; ctx.fillRect(i*width-1,v-1,3,2);
      }
    }
  };
  paint(null);
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace; tex.anisotropy=ANISO;
  const img=new Image(); img.onload=()=>{ paint(img); tex.needsUpdate=true; }; img.src='logo.png';
  const env=new THREE.SphereGeometry(1,96,32), p=env.attributes.position;
  for (let i=0;i<p.count;i++) {
    const z=p.getY(i), a=env.attributes.uv.getX(i)*Math.PI*48;
    const r=5.6*(1+.195*z-.045*z*z)*(1-.010*Math.cos(a));
    p.setXYZ(i,p.getX(i)*r,p.getY(i)*17,p.getZ(i)*r);
  }
  env.rotateX(Math.PI/2); env.computeVertexNormals();
  const body=new THREE.Mesh(env,new THREE.MeshStandardMaterial({map:tex,roughness:.83}));
  body.name='Envolvente'; g.add(body);

  // El dirigible se arma antes de cargar los materiales generales.
  const enamel=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.46,metalness:.32});
  const glass=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.13,metalness:.22,envMapIntensity:1.22});
  const hull=[], panes=[], props=[];
  const dark=0x223039, blue=0x314e59, brass=0xc89853, red=0xb9432d, rim=0xb6b9ad, cord=0x51483b;
  const V=(...args)=>new THREE.Vector3(...args);
  const box=(x,y,z,w,h,d,c,rx=0,ry=0,rz=0)=>hull.push([BOXG,mtx(x,y,z,rx,ry,rz,w,h,d),c]);
  const line=(a,b,r,c)=>hull.push([new THREE.TubeGeometry(new THREE.LineCurve3(a,b),1,r,5),null,c]);
  const drum=(x,y,z,r1,r2,len,c)=>hull.push([new THREE.CylinderGeometry(r1,r2,len,16),mtx(x,y,z,Math.PI/2),c]);
  const batch=(parent,parts,mat,name)=>{
    const mesh=new THREE.Mesh(mergeColored(parts),mat);
    mesh.name=name; parent.add(mesh); return mesh;
  };
  // Cada estabilizador lleva un timón separado por una ranura y dos bisagras.
  const panel=(points,thickness)=>{
    const path=new THREE.Shape(points.map(([z,r])=>new THREE.Vector2(z,r)));
    const fin=new THREE.ExtrudeGeometry(path,{depth:thickness,bevelSize:.026,bevelThickness:.026,bevelSegments:1});
    return fin.translate(0,0,-thickness*.5).rotateY(-Math.PI/2);
  };
  const fin=panel([[-10.15,1.54],[-13.48,6.15],[-13.85,6.4],[-15.95,6.65],[-15.14,1.03]],.17);
  const rudder=panel([[-15.24,1.05],[-16.05,6.66],[-17.57,6.81],[-17.57,6.47],[-16.58,.93]],.115);
  const band=panel([[-14.93,2],[-15.62,6.61],[-15.17,6.55],[-14.49,2]],.179);
  for (let i=0;i<4;i++) {
    const a=i*Math.PI/2, turn=mtx(0,0,0,0,0,a);
    hull.push([fin,turn,red],[rudder,turn,0x963629],[band,turn,0xe9b646]);
    for (const y of [2.64,5.74])
      hull.push([BOXG,mtx(0,y,-15.04-.143*y,0,0,0,.246,.165,.37).premultiply(turn),dark]);
    const anchor=V(0,5.23,-14.25).applyMatrix4(turn);
    line(anchor,V(0,5.23,-14.25).applyMatrix4(mtx(0,0,0,0,0,a+Math.PI/2)),.021,cord);
    line(anchor,V(0,4.29,-7.6).applyMatrix4(turn),.018,cord);
  }
  drum(0,0,-16.95,.84,.36,.58,dark);
  drum(0,0,-17.31,.39,.23,.17,brass);
  drum(0,0,16.98,.34,.99,.36,brass);

  // Cabina y suspensión, con ventanas separadas para mantener los reflejos.
  hull.push([new RoundedBoxGeometry(2.28,1.79,6.68,2,.45),mtx(0,-6.19,0),blue]);
  hull.push([new RoundedBoxGeometry(2.34,.235,6.32,1,.1),mtx(0,-5.5,0),dark]);
  box(0,-6.27,3.32,2.02,.135,.098,brass);
  for (const side of [-1,1]) {
    const x=side*1.15;
    for (let j=-3;j<=3;j++) {
      box(x,-5.98,.804*j,.08,.739,.757,dark);
      panes.push([BOXG,mtx(x*1.036,-5.977,.804*j,0,0,0,.046,.616,.684),0x395660]);
    }
    panes.push([BOXG,mtx(.45*side,-5.992,3.332,0,0,0,.83,.57,.052),0x405f6b]);
    box(x,-6.444,0,.05,.124,5.77,brass);
    box(x,-6.645,0,.045,.056,5.77,rim);
    for (const z of [-2.16,2.16]) {
      line(V(x,-5.54,z),V(side*3.62,-4.02,z*1.47),.053,rim);
      line(V(x,-5.54,z),V(side*4.21,-3.46,-z*1.47),.022,cord);
      line(V(x*.78,-6.91,z),V(x*.88,-7.35,z),.058,dark);
    }
    line(V(x*.88,-7.35,-2.64),V(x*.88,-7.35,2.64),.078,dark);
    line(V(x*.88,-7.35,2.64),V(x*.88,-7.17,3.02),.078,dark);
    // Góndolas motrices con entrada, abrazaderas, rejillas y soporte tubular.
    const ex=side*3.8, ey=-5.71;
    for (const z of [-1.61,-.36]) {
      line(V(x,-6.55,z),V(ex,ey,z),.096,blue);
      line(V(x,-5.55,z),V(ex,ey,z),.066,rim);
    }
    drum(ex,ey,-.93,.515,.46,1.51,blue);
    drum(ex,ey,-.025,.403,.52,.31,rim);
    drum(ex,ey,.133,.325,.324,.029,dark);
    drum(ex,ey,-1.88,.467,.202,.42,dark);
    for (const z of [-.32,-1.59]) drum(ex,ey,z,.525,.525,.1,brass);
    for (let k=0;k<5;k++) box(ex+side*.477,ey,-.57-.163*k,.068,.346,.071,dark,-.23);
    // Las palas giran juntas sobre el eje Z sin mover la carcasa.
    const pr=new THREE.Group(); pr.position.set(ex,ey,-2.19); g.add(pr); props.push(pr);
  }
  batch(g,hull,enamel,'Góndola, motores y empenaje');
  batch(g,panes,glass,'Cristales');
  const rotor=[];
  const blade=new THREE.Shape([[.02,.1],[.132,.36],[.107,.71],[-.015,1.05],[-.16,1.05],[-.108,.53],[-.067,.22]].map(([x,y])=>new THREE.Vector2(x,y)));
  const foil=new THREE.ExtrudeGeometry(blade,{depth:.043,bevelEnabled:false}).translate(0,0,-.0215).rotateY(.29);
  for (let i=0;i<3;i++) {
    const spin=mtx(0,0,0,0,0,i*Math.PI*2/3);
    rotor.push([foil,spin,dark],[BOXG,mtx(-.086,1.101,.026,0,.29,0,.147,.115,.048).premultiply(spin),0xebb645]);
  }
  rotor.push([new THREE.CylinderGeometry(.209,.118,.346,16),mtx(0,0,-.012,Math.PI/2),brass]);
  const blades=batch(props[0],rotor,enamel,'Hélice'); props[1].add(blades.clone());
  g.userData.props=props;
  g.traverse(o=>{ if (o.isMesh) o.castShadow=true; });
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
// Cada lámina se orienta a la cámara. En la matriz viajan los dos ejes
// proyectados, la región del atlas, la opacidad y el centro local.
let mistQuad, mistMaterial;
function mistBatch(capacity) {
  if (!mistQuad) {
    mistQuad=new THREE.PlaneGeometry(1,1);
    mistMaterial=new THREE.ShaderMaterial({
      uniforms:{ atlas:{value:T.mist} }, transparent:true, depthWrite:false,
      vertexShader:`
        varying vec2 vUV;
        varying vec4 vTint;
        varying float vHeight;
        void main() {
          vec4 p=modelViewMatrix*vec4(instanceMatrix[3].xyz,1.);
          float a=instanceMatrix[2].y*smoothstep(.35,2.4,-p.z);
          vec2 offset=mat2(instanceMatrix[0].xy,instanceMatrix[1].xy)*position.xy;
          p.xy+=offset;
          // Altura sobre el origen de la nube, incluso al inclinar la cámara.
          vHeight=instanceMatrix[2].z>.5 ? instanceMatrix[3].y+dot(viewMatrix[1].xy,offset) : 1.;
          vUV=vec2((uv.x+instanceMatrix[2].x)*.5,uv.y);
          vTint=vec4(instanceColor,a);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        uniform sampler2D atlas;
        varying vec2 vUV;
        varying vec4 vTint;
        varying float vHeight;
        void main() {
          gl_FragColor=texture2D(atlas,vUV)*vTint;
          gl_FragColor.a*=smoothstep(0.,.62,vHeight);
        }`,
    });
  }
  const batch=new THREE.InstancedMesh(mistQuad,mistMaterial,capacity);
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  batch.count=0;
  return batch;
}
function mistQuadAt(batch,x,y,z,w,h,rot,opacity,bubble=0) {
  const data=batch.instanceMatrix.array, i=batch.count++*16, c=Math.cos(rot), s=Math.sin(rot);
  data[i]=w*c; data[i+1]=w*s; data[i+4]=-h*s; data[i+5]=h*c;
  data[i+8]=bubble; data[i+9]=opacity; data[i+10]=batch.userData.bubbles===false ? 1 : 0;
  data[i+12]=x; data[i+13]=y; data[i+14]=z;
}
export function makeMist(seeds,palette,bubbles) {
  const batch=mistBatch(bubbles ? 64 : 16);
  batch.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,2,0),9);
  batch.userData={seeds,bubbles,age:0};
  const veil=new THREE.Color(0xe4e2dc), white=new THREE.Color(0xffffff);
  for (let i=0;i<batch.instanceMatrix.count;i++) {
    _c.setHex(palette[i%palette.length]);
    if (i<16) _c.lerp(veil,.21);
    else _c.lerp(white,.69).multiplyScalar(2.25);
    batch.setColorAt(i,_c);
  }
  updateMist(batch,0,12);
  return batch;
}
export function updateMist(batch,dt,life) {
  const data=batch.userData, t=data.age+=dt, low=Q===QUALITY.baja;
  const dist=camera.position.distanceToSquared(batch.position);
  batch.visible=dist<320*320;
  if (!batch.visible) return;
  const far=dist>70*70, fade=clamp(life*.5,0,1);
  const total=data.bubbles ? (far ? 24 : low ? 40 : 64) : (far ? 8 : low ? 12 : 16);
  batch.count=0;
  for (let i=0;i<total;i++) {
    const {a,r,h,d,v}=data.seeds[i%16], phase=a+v*t;
    if (i<16) {
      const angle=a+.16*Math.sin(phase), size=d*3.03*(1+.065*Math.sin(2*phase));
      const height=h+.045*t+.18*Math.sin(phase);
      const opacity=(data.bubbles ? .39 : .91)*(far ? 1.24 : low ? 1.1 : 1);
      const radius=(!data.bubbles && i<3) ? r*.54 : r;
      mistQuadAt(batch,radius*Math.cos(angle),height,radius*Math.sin(angle),size,size*.89,phase*.61,fade*Math.min(1,opacity));
    } else {
      const cycle=(t*v*.25+i*.618)%1, angle=a+i*2.4+.12*Math.sin(phase);
      const radius=.43+((r+.47*i)%5.1), size=.29+1.51*((i*.7548)%1)**2;
      const alpha=fade*Math.min(1,cycle*9,(1-cycle)*8);
      mistQuadAt(batch,radius*Math.cos(angle),.22+cycle*5,radius*Math.sin(angle),size,size,.2*Math.sin(phase+i),alpha,1);
    }
  }
  batch.instanceMatrix.needsUpdate=true;
}
export const fx = (() => {
  const tubes = [];
  const TUBE = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); TUBE.translate(0, 0.5, 0);
  for (let i = 0; i < 110; i++) { const m = new THREE.Mesh(TUBE, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.visible = false; scene.add(m); tubes.push({ m, t: 0 }); }
  let ti = 0;
  const N = 600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N), maxLife = new Float32Array(N), grav = new Float32Array(N);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); pg.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); pg.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  pg.setAttribute('aVelocity',new THREE.BufferAttribute(vel,3));
  const pm = new THREE.ShaderMaterial({
    uniforms:{ map:{value:null}, uPR:{value:1} }, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
      attribute vec3 aColor, aVelocity;
      attribute float aSize, aAlpha;
      uniform float uPR;
      varying vec4 vTint;
      varying vec3 vTrail;
      void main() {
        if (aAlpha<=0.) { gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; return; }
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vec2 velocity=(mat3(viewMatrix)*aVelocity).xy;
        velocity.y*=-1.;
        float speed=length(velocity);
        float stretch=1.+min(1.9,speed*.18)*aAlpha;
        vTrail=vec3(speed>.001 ? velocity/speed : vec2(1.,0.),stretch);
        vTint=vec4(aColor,aAlpha);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(aSize*uPR*380.*stretch/max(.5,-mv.z),1.,78.);
      }`,
    fragmentShader:`
      uniform sampler2D map;
      varying vec4 vTint;
      varying vec3 vTrail;
      void main() {
        vec2 p=gl_PointCoord-.5;
        vec2 q=vec2(dot(p,vTrail.xy),dot(p,vec2(-vTrail.y,vTrail.x))*vTrail.z);
        float glow=texture2D(map,q+.5).a;
        float core=glow*glow*smoothstep(-.46,.24,q.x);
        gl_FragColor=vec4(vTint.rgb*(.56+.72*core)+.78*core,glow*vTint.a);
      }`,
  });
  const points=new THREE.Points(pg,pm); points.frustumCulled=false; points.visible=false; scene.add(points);
  let pi=0, qi=0, dust;
  const puffs=[], flashes=[];
  const lights = [new THREE.PointLight(0xffc070, 0, 9, 2), new THREE.PointLight(0xffc070, 0, 9, 2)]; const lt = [0, 0]; let li = 0;
  lights.forEach((l) => scene.add(l));
  const bigL = new THREE.PointLight(0xffb060, 0, 40, 1.6); scene.add(bigL); let bigT = 0, bigT0 = 1, bigI = 0;
  const fballs = [], rings = []; let fi = 0, ri = 0;
  const RINGG=new THREE.RingGeometry(.79,1,48,5);
  RINGG.rotateX(-Math.PI/2);
  const ringFade=[];
  for (const intensity of [0,.22,.08,.29,1,0]) for (let i=0;i<=48;i++) ringFade.push(intensity,intensity,intensity);
  RINGG.setAttribute('color',new THREE.Float32BufferAttribute(ringFade,3));
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(RINGG, new THREE.MeshBasicMaterial({ vertexColors:true, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.visible = false; scene.add(m); rings.push({ m, t: 0, life: 1, r: 1 }); }
  const tube = (a, b, color, w, life) => { const T2 = tubes[ti++ % tubes.length]; _v.subVectors(b, a); const len = _v.length(); if (len < 0.05) return; T2.m.position.copy(a); T2.m.scale.set(w, len, w); T2.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v.divideScalar(len)); T2.m.material.color.setHex(color); T2.m.material.opacity = 1; T2.m.visible = true; T2.t = life; T2.life = life; };
  return {
    init() {
      pm.uniforms.map.value = T.soft;
      dust=mistBatch(120); dust.frustumCulled=false; dust.visible=false; scene.add(dust);
      for (let i=0;i<40;i++) puffs.push({p:new THREE.Vector3(),tint:new THREE.Color(),t:0,life:0});
      for (let i=0;i<6;i++) {
        const s=new THREE.Sprite(new THREE.SpriteMaterial({map:T.flash,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}));
        s.visible=false; scene.add(s); flashes.push({s,t:0,life:.05});
      }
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
        const k = pi++ % (Q===QUALITY.baja ? N/2 : N); pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
        _v.set(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.8));
        vel[k * 3] = _v.x; vel[k * 3 + 1] = _v.y; vel[k * 3 + 2] = _v.z;
        col[k * 3] = _c.r * 3; col[k * 3 + 1] = _c.g * 3; col[k * 3 + 2] = _c.b * 3;
        size[k] = sz * (0.6 + Math.random() * 0.8); maxLife[k] = life[k] = lifeT * (0.6 + Math.random() * 0.8); grav[k] = g; alpha[k] = 1;
      }
      pg.attributes.aColor.needsUpdate=true;
      pg.attributes.aSize.needsUpdate=true;
    },
    puff(p, color = 0xd8d0c0, size = 1, life = 0.9, vy = 0.6, opacity = 0.55) {
      for (let tries=0;tries<puffs.length;tries++) {
        const P=puffs[qi++%puffs.length];
        if (P.t<P.life) continue;
        P.p.copy(p); P.tint.setHex(color); P.op=opacity; P.rot=Math.random()*6.28;
        P.t=0; P.life=life; P.size=size; P.vy=vy;
        return;
      }
    },
    muzzle(p, size = 0.5) {
      const P=flashes.find(f=>!f.s.visible) || flashes[0];
      if (P) { P.s.position.copy(p); P.s.scale.setScalar(size * (0.8 + Math.random() * 0.4)); P.s.material.rotation = Math.random() * 6.28; P.s.material.opacity = 1; P.s.visible = true; P.t = 0; }
      const L = lights[li]; L.position.copy(p); L.intensity = 14; lt[li] = 0.05; li = (li + 1) % 2;
    },
    update(dt) {
      for (const T2 of tubes) if (T2.m.visible) { T2.t -= dt; T2.m.material.opacity = Math.max(0, T2.t / (T2.life || 0.06)); if (T2.t <= 0) T2.m.visible = false; }
      for (const F of fballs) if (F.s.visible) { F.t += dt; const k = F.t / F.life; if (k >= 1) { F.s.visible = false; continue; } F.s.scale.setScalar(F.r * (0.35 + Math.sqrt(k) * 0.9)); F.s.material.opacity = (1 - k) * (1 - k); }
      for (const R2 of rings) if (R2.m.visible) { R2.t += dt; const k = R2.t / R2.life; if (k >= 1) { R2.m.visible = false; continue; } if (R2.grow) R2.m.scale.setScalar(R2.r * (0.2 + k * 1.1)); R2.m.material.opacity = 1 - k; }
      if (bigT > 0) { bigT -= dt; bigL.intensity = bigI * Math.max(0, bigT / bigT0); if (bigT <= 0) bigL.intensity = 0; }
      let active=false;
      for (let k=0;k<N;k++) {
        if (life[k]<=0) continue;
        life[k]-=dt; vel[k*3+1]-=grav[k]*dt;
        pos[k*3]+=vel[k*3]*dt; pos[k*3+1]+=vel[k*3+1]*dt; pos[k*3+2]+=vel[k*3+2]*dt;
        alpha[k]=Math.max(0,life[k]/maxLife[k]);
        active=true;
      }
      points.visible=active;
      if (active) {
        pg.setDrawRange(0,Q===QUALITY.baja ? N/2 : N);
        pg.attributes.position.needsUpdate=true;
        pg.attributes.aAlpha.needsUpdate=true;
        pg.attributes.aVelocity.needsUpdate=true;
      }
      for (const F of flashes) if (F.s.visible) {
        F.t+=dt; F.s.visible=F.t<F.life; F.s.material.opacity=1-F.t/F.life;
      }
      if (dust) {
        dust.count=0;
        const low=Q===QUALITY.baja;
        for (const P of puffs) {
          if (P.t>=P.life) continue;
          P.t+=dt;
          if (P.t>=P.life || P.p.distanceToSquared(camera.position)>240*240) continue;
          const age=P.t/P.life, f=Math.sqrt(age), w=P.size*(.4+1.45*f);
          const opacity=P.op*(1-age)*Math.min(1,age*12);
          const x=P.p.x, y=P.p.y+P.vy*P.t, z=P.p.z;
          dust.setColorAt(dust.count,P.tint);
          mistQuadAt(dust,x+.08*w*f,y,z,w,w*(.68+.28*f),P.rot+.4*age,opacity);
          // Los impactos anchos levantan dos lenguas a ras del suelo.
          if (!low && P.size>=1.6 && P.life>=.6 && P.vy<=.65) {
            for (const side of [-1,1]) {
              const d=side*w*.39*f;
              dust.setColorAt(dust.count,P.tint);
              mistQuadAt(dust,x+d*Math.cos(P.rot),P.p.y+.06*w,z+d*Math.sin(P.rot),w*.78,w*.32,.14*side,opacity*.85);
            }
          }
        }
        dust.visible=dust.count>0;
        if (dust.visible) {
          dust.instanceMatrix.needsUpdate=true;
          dust.instanceColor.needsUpdate=true;
        }
      }
      for (let i = 0; i < 2; i++) { if (lt[i] > 0) { lt[i] -= dt; if (lt[i] <= 0) lights[i].intensity = 0; } }
    },
    setPR(pr) { pm.uniforms.uPR.value = pr; },
    noAO: () => [points, ...tubes.map((t) => t.m), dust, ...flashes.map((p) => p.s), ...fballs.map((f) => f.s), ...rings.map((r) => r.m)],
  };
})();

/* ---------- objetos nuevos: vidrio, efectos y proyectiles ---------- */
const glassCache = new Map();
let GLASS_M = null, BUBBLE_M = null;
export function glassOf(t) {
  if (glassCache.has(t)) return glassCache.get(t);
  const v = vidrioPartes(t); let r = null;
  if (v) {
    if (!GLASS_M) {
      GLASS_M = new THREE.MeshStandardMaterial({ color: 0xfff6e8, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.24, depthWrite: false, envMapIntensity: 1.9, emissive: 0xffc070, emissiveIntensity: 0.3 });
      BUBBLE_M = new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0, iridescence: 1, iridescenceIOR: 1.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 });
    }
    r = { geo: mergeColored(v.parts.map(([g, m]) => [g, m, 0xffffff])), mat: v.kind === 'bubble' ? BUBBLE_M : GLASS_M };
  }
  glassCache.set(t, r); return r;
}
function glassOn(mesh, t) {
  const G = t ? glassOf(t) : null;
  if (!G) { if (mesh.userData.glass) mesh.userData.glass.visible = false; return; }
  let g = mesh.userData.glass;
  if (!g) { g = new THREE.Mesh(G.geo, G.mat); g.renderOrder = 3; mesh.add(g); mesh.userData.glass = g; }
  g.geometry = G.geo; g.material = G.mat; g.visible = true;
}
/* el objeto completo (con vidrio si tiene) para el piso y los íconos */
export function itemMesh(item) {
  const m = new THREE.Mesh(itemGeo(item), M.weapon); m.castShadow = true;
  if (item && item.kind === 'g') glassOn(m, item.type);
  return m;
}
/* hélice del Ventilador sobre la cabeza: el centro con carita queda quieto y las aspas giran */
let heliceG = null;
export function makeHelice() {
  if (!heliceG) { const P = helicePartes(2.4); heliceG = { hub: mergeTagged(P.hub), blades: mergeTagged(P.blades) }; }
  const g = new THREE.Group(), hub = new THREE.Mesh(heliceG.hub, M.weapon), bl = new THREE.Mesh(heliceG.blades, M.weapon);
  hub.castShadow = bl.castShadow = true; g.add(hub, bl); g.userData.blades = bl; return g;
}
let redG = null, jaulaG = null, bolaG = null;
export function makeNetFly() { if (!redG) redG = mergeTagged(redVolandoPartes()); const m = new THREE.Mesh(redG, M.weapon); m.castShadow = true; return m; }
export function makeNetCage() { if (!jaulaG) jaulaG = mergeTagged(redJaulaPartes()); const m = new THREE.Mesh(jaulaG, M.weapon); m.castShadow = true; return m; }
export function makeFireball() { if (!bolaG) bolaG = mergeTagged(bolaPartes(4)); return new THREE.Mesh(bolaG, M.weapon); }
export function makeDevice(type) { const m = new THREE.Mesh(deviceGeo(type), M.weapon); m.castShadow = true; return m; }

/* cartas españolas para tirar: una textura con las 40 cartas */
let cardMats = null; const cardGeo = new Map();
const CARD_NUMS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const PIP_POS = { 1: [[0.5, 0.5]], 2: [[0.5, 0.3], [0.5, 0.7]], 3: [[0.5, 0.24], [0.5, 0.5], [0.5, 0.76]], 4: [[0.32, 0.3], [0.68, 0.3], [0.32, 0.7], [0.68, 0.7]], 5: [[0.32, 0.27], [0.68, 0.27], [0.5, 0.5], [0.32, 0.73], [0.68, 0.73]], 6: [[0.32, 0.24], [0.68, 0.24], [0.32, 0.5], [0.68, 0.5], [0.32, 0.76], [0.68, 0.76]], 7: [[0.32, 0.22], [0.68, 0.22], [0.5, 0.36], [0.32, 0.5], [0.68, 0.5], [0.32, 0.78], [0.68, 0.78]] };
function drawPip(x, palo, cx, cy, s) {
  x.save(); x.translate(cx, cy); x.scale(s, s);
  if (palo === 'espada') {
    x.fillStyle = '#c9d2dc'; x.strokeStyle = '#3a4a6a'; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(0, -30); x.lineTo(4, -22); x.lineTo(3.2, 12); x.lineTo(-3.2, 12); x.lineTo(-4, -22); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = '#d8a020'; x.fillRect(-11, 12, 22, 4); x.fillStyle = '#2a5ad8'; x.fillRect(-3, 16, 6, 11); x.fillStyle = '#d8a020'; x.beginPath(); x.arc(0, 30, 4, 0, 7); x.fill();
  } else if (palo === 'basto') {
    x.rotate(0.35); const g = x.createLinearGradient(-6, 0, 6, 0); g.addColorStop(0, '#2f6a22'); g.addColorStop(0.5, '#5aa83a'); g.addColorStop(1, '#2a5a1c');
    x.fillStyle = g; x.beginPath(); x.moveTo(-4, 30); x.lineTo(4, 30); x.lineTo(8, -26); x.quadraticCurveTo(0, -36, -8, -26); x.closePath(); x.fill();
    x.fillStyle = '#7a4a1e'; for (const [a, b] of [[-3, -12], [4, 2], [-2, 14]]) { x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); }
  } else if (palo === 'oro') {
    const g = x.createRadialGradient(-6, -6, 2, 0, 0, 22); g.addColorStop(0, '#fff2a0'); g.addColorStop(0.6, '#f0b830'); g.addColorStop(1, '#a8701a');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 21, 0, 7); x.fill(); x.strokeStyle = '#8a5a10'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 15, 0, 7); x.stroke();
    x.fillStyle = '#e8502a'; x.beginPath(); x.arc(0, 0, 6, 0, 7); x.fill();
  } else {
    x.fillStyle = '#d8a020'; x.beginPath(); x.moveTo(-15, -24); x.quadraticCurveTo(-14, 2, -3, 6); x.lineTo(-3, 18); x.lineTo(-11, 24); x.lineTo(11, 24); x.lineTo(3, 18); x.lineTo(3, 6); x.quadraticCurveTo(14, 2, 15, -24); x.closePath(); x.fill();
    x.fillStyle = '#c8202a'; x.fillRect(-13, -24, 26, 6);
  }
  x.restore();
}
function drawCard(x, ox, oy, W, H, palo, n) {
  x.save(); x.translate(ox, oy);
  x.fillStyle = '#f6f1e4'; x.beginPath(); x.roundRect(2, 2, W - 4, H - 4, 10); x.fill();
  const col = { espada: '#2a5ad8', basto: '#2f8a3a', oro: '#d8a020', copa: '#d8303a' }[palo], gaps = { oro: 0, copa: 1, espada: 2, basto: 3 }[palo];
  x.strokeStyle = col; x.lineWidth = 3; x.strokeRect(12, 14, W - 24, H - 28);
  x.fillStyle = '#f6f1e4'; for (let i = 0; i < gaps; i++) { const yy = 14 + (H - 28) * (i + 1) / (gaps + 1); x.fillRect(9, yy - 5, 6, 10); x.fillRect(W - 15, yy - 5, 6, 10); }
  x.fillStyle = '#222'; x.font = 'bold 20px Georgia, serif'; x.textAlign = 'left'; x.fillText(String(n), 16, 34); x.textAlign = 'right'; x.fillText(String(n), W - 16, H - 18);
  if (n <= 7) { const s = n === 1 ? 1.35 : n <= 3 ? 0.7 : 0.55; for (const [u, v] of PIP_POS[n]) drawPip(x, palo, u * W, v * H, s); }
  else {
    x.fillStyle = n === 10 ? '#3a8ad8' : n === 11 ? '#c8602a' : '#8a2ad8'; x.fillRect(W * 0.32, H * 0.38, W * 0.36, H * 0.42);
    x.fillStyle = '#f2c8a0'; x.beginPath(); x.arc(W * 0.5, H * 0.3, 14, 0, 7); x.fill();
    if (n === 12) { x.fillStyle = '#f2c230'; x.fillRect(W * 0.38, H * 0.18, W * 0.24, 8); }
    drawPip(x, palo, W * 0.68, H * 0.55, 0.5);
  }
  x.restore();
}
function buildCardMats() {
  const W = 128, H = 192, cv = document.createElement('canvas'); cv.width = W * 10; cv.height = H * 4;
  const x = cv.getContext('2d');
  PALOS.forEach((palo, r) => CARD_NUMS.forEach((n, c) => drawCard(x, c * W, r * H, W, H, palo, n)));
  const front = new THREE.CanvasTexture(cv); front.colorSpace = THREE.SRGBColorSpace; front.anisotropy = ANISO;
  const bv = document.createElement('canvas'); bv.width = W; bv.height = H; const b = bv.getContext('2d');
  b.fillStyle = '#f6f1e4'; b.beginPath(); b.roundRect(2, 2, W - 4, H - 4, 10); b.fill(); b.fillStyle = '#24409a'; b.fillRect(10, 10, W - 20, H - 20);
  b.strokeStyle = '#c8d0f0'; b.lineWidth = 2; for (let i = -H; i < W + H; i += 14) { b.beginPath(); b.moveTo(i, 10); b.lineTo(i + H, H - 10); b.stroke(); b.beginPath(); b.moveTo(i + H, 10); b.lineTo(i, H - 10); b.stroke(); }
  const back = new THREE.CanvasTexture(bv); back.colorSpace = THREE.SRGBColorSpace;
  const edge = new THREE.MeshStandardMaterial({ color: 0xf0ead8, roughness: 0.6 });
  cardMats = [edge, edge, edge, edge, new THREE.MeshStandardMaterial({ map: front, roughness: 0.45 }), new THREE.MeshStandardMaterial({ map: back, roughness: 0.5 })];
}
export function makeCard(i) {
  if (!cardMats) buildCardMats();
  i = ((i % 40) + 40) % 40;
  let g = cardGeo.get(i);
  if (!g) {
    g = new THREE.BoxGeometry(0.11, 0.165, 0.003); const uv = g.attributes.uv, c = i % 10, r = Math.floor(i / 10);
    for (let v = 16; v < 20; v++) { const u0 = uv.getX(v), v0 = uv.getY(v); uv.setXY(v, (c + u0) / 10, 1 - (r + 1 - v0) / 4); }
    cardGeo.set(i, g);
  }
  const m = new THREE.Mesh(g, cardMats); m.castShadow = true; return m;
}
/* el remolino de la Lanza del Tejido Cósmico: un agujero negro con disco de luz y anillos dorados */
let vortexTex = null;
export function makeVortex() {
  if (!vortexTex) {
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
    const img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const dx = (i + 0.5) / N * 2 - 1, dy = (j + 0.5) / N * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const arms = 0.5 + 0.5 * Math.sin(a * 3 + r * 14), fade = Math.max(0, 1 - r) * Math.min(1, (r - 0.15) * 6), k = (i + j * N) * 4;
      const w = Math.pow(arms, 2.2) * fade;
      img.data[k] = 255 * (0.55 + 0.45 * (1 - r)); img.data[k + 1] = 255 * (0.25 + 0.5 * Math.max(0, 0.6 - r)); img.data[k + 2] = 255 * (0.95 - r * 0.4); img.data[k + 3] = 255 * Math.min(1, w * 1.6);
    }
    x.putImageData(img, 0, 0); vortexTex = new THREE.CanvasTexture(cv); vortexTex.colorSpace = THREE.SRGBColorSpace;
  }
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.6, 24, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: vortexTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  disc.rotation.x = -Math.PI / 2;
  const gold = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.4), toneMapped: false });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 8, 64), gold), r2 = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.035, 8, 64), gold);
  r1.rotation.x = 1.2; r2.rotation.set(1.9, 0.4, 0);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.03, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 2.4), toneMapped: false }));
  g.add(core, disc, r1, r2, halo); g.userData = { disc, r1, r2, halo };
  return g;
}
/* apagado: el cuerpo queda gris y opaco; mundo alterado: los demás se ven como fantasmas violetas */
let OFF_M = null, ALT_M = null;
function swapMats(H, key, mat, on) {
  H.model.traverse((o) => { if (!o.isMesh) return; if (on) { o.userData[key] = o.material; o.material = mat; } else if (o.userData[key]) { o.material = o.userData[key]; o.userData[key] = null; } });
}
export function setOff(H, on) {
  if (!H || !H.real || !!H.offOn === on || (on && H.holoOn)) return; H.offOn = on;
  if (!OFF_M) OFF_M = new THREE.MeshStandardMaterial({ color: 0x45474c, roughness: 0.9, metalness: 0.05 });
  swapMats(H, 'matOff', OFF_M, on);
}
export function setAltGhost(H, on) {
  if (!H || !H.real || !!H.altOn === on) return; H.altOn = on;
  if (!ALT_M) ALT_M = new THREE.MeshStandardMaterial({ color: 0x1a0428, emissive: 0x7a22d8, emissiveIntensity: 1.1, transparent: true, opacity: 0.5, roughness: 0.3, depthWrite: false });
  swapMats(H, 'matAlt', ALT_M, on);
}
const paintMats = new Map();
export function paintMat(hex) { let m = paintMats.get(hex); if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.32, metalness: 0.02, emissive: hex, emissiveIntensity: 0.08 }); paintMats.set(hex, m); } return m; }

/* ---------- escondite: todo lo que se puede tocar para convertirse en eso ---------- */
export const TOUCH = [];
let touchRec = false;
export function touchRecord(on) { touchRec = on; if (on) TOUCH.length = 0; }
export function touchPush(kind, x, y, z, ry, spec) { if (touchRec) TOUCH.push({ kind, x, y, z, ry, spec }); }
const FURN_TOUCH = { sofa: 'sofa', armchair: 'sillon', coffeeTable: 'mesita', chair: 'silla', table: 'mesa', tv: 'tele', bookcase: 'biblioteca', bed: 'cama', nightstand: 'mesaluz', wardrobe: 'ropero', counter: 'mesada', fridge: 'heladera', lamp: 'lampara', plant: 'planta', sideboard: 'aparador', fireplace: 'chimenea', piano: 'piano', billiard: 'pool', desk: 'escritorio', toilet: 'inodoro', sink: 'lavatorio', shower: 'ducha', bunk: 'cucheta', toyBox: 'juguetero', kidDesk: 'escritorio', globe: 'globo', filing: 'archivero', bathtub: 'banera' };
let furnDepth = 0;
for (const [fn, kind] of Object.entries(FURN_TOUCH)) {
  const f = FURN[fn]; if (!f) continue;
  FURN[fn] = function (K, ...a) {
    if (touchRec && (furnDepth === 0 || fn === 'chair')) { const p = K.w(0, 0, 0), q = K.w(0, 0, 1); touchPush(kind, p.x, p.y, p.z, Math.atan2(q.x - p.x, q.z - p.z), { fn, a }); }
    furnDepth++; try { return f(K, ...a); } finally { furnDepth--; }
  };
}
Object.assign(PROP_NAMES, { sofa: 'un sofá', mesita: 'una mesita ratona', biblioteca: 'una biblioteca', cama: 'una cama', mesaluz: 'una mesa de luz', ropero: 'un ropero', mesada: 'una mesada', aparador: 'un aparador', chimenea: 'una chimenea', piano: 'un piano', pool: 'una mesa de pool', escritorio: 'un escritorio', inodoro: 'un inodoro', lavatorio: 'un lavatorio', ducha: 'una ducha', cucheta: 'una cucheta', juguetero: 'una caja de juguetes', globo: 'un globo terráqueo', archivero: 'un archivero', banera: 'una bañera', arbol: 'un árbol', arbusto: 'un arbusto', roca: 'una piedra', auto: 'un auto', banco: 'un banco de plaza', contenedor: 'un contenedor', farol: 'un farol' });
/* arma el modelo exacto del objeto tocado (mismo tamaño y colores cuando se puede) */
function makeTouchDisguise(spec) {
  /* cada lote se crea recién cuando el objeto lo usa (algunos usan nombres propios: glow → glowV) */
  const ALIAS = { glow: 'glowV', tbark: 'bark', tleaves: 'leaves' }, made = {};
  const B = new Proxy(made, { get(t, k) { if (typeof k !== 'string') return t[k]; if (!(k in t)) { const mat = M[ALIAS[k] || k]; t[k] = mat ? new Batch(mat, { cast: k !== 'glassT' && k !== 'glow' }) : null; } return t[k]; } });
  const model = new THREE.Group();
  const was = touchRec; touchRec = false;
  try {
    if (spec.fn === 'car') { const g = litoralGroup(spec.a[0]); if (g) model.add(g); else addCar(B, 0, 0, 0, 0, spec.a[0]); }
    else if (spec.fn === 'tree') addTree(B, 0, 0, 0, spec.a[0], spec.a[1]);
    else if (spec.fn === 'bush') addBush(B, 0, 0, 0, spec.a[0]);
    else if (spec.fn === 'rock') addRock(B, 0, 0, 0, spec.a[0], spec.a[1], spec.a[2], 0);
    else if (spec.fn === 'bench') addBench(B, 0, 0, 0, 0);
    else if (spec.fn === 'dumpster') addDumpster(B, 0, 0, 0, 0);
    else if (spec.fn === 'lamp') addLamp(B, 0, 0, 0, 0);
    else if (FURN[spec.fn]) FURN[spec.fn](new Kit(B, 0, 0, 0, 0), ...(spec.a || []));
  } finally { touchRec = was; }
  for (const batch of Object.values(made)) if (batch) batch.build(model);
  model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  return model;
}

/* ---------- calidad y posprocesado ---------- */
export const QUALITY = {
  alta: { name: 'Alta', pr: 1.5, pixels: Infinity, pickupRange: Infinity, shadow: 4096, shadowExt: 95, grass: 82000, patch: 100, water: 'hq', ao: true, bloom: false, msaa: 4, lod: 330, fog: 0.00078, farK: 1.35 },
  media: { name: 'Media', pr: 1, pixels: 1920 * 1080, pickupRange: 320, shadow: 2048, shadowExt: 70, grass: 30000, patch: 76, water: 'lq', ao: false, bloom: false, msaa: 4, lod: 240, fog: 0.0009, farK: 1.15 },
  baja: { name: 'Baja', pr: 0.8, pixels: 1280 * 720, pickupRange: 180, shadow: 1024, shadowExt: 52, grass: 5000, patch: 44, water: 'lq', ao: false, bloom: false, msaa: 0, lod: 125, fog: 0.00105, farK: 0.9 },
};
export let Q = QUALITY.alta, qName = 'alta';
let composer = null, aoPass = null;
function buildComposer() {
  if (composer) {
    // GTAOPass.dispose() de Three r187 omite estos dos materiales propios.
    aoPass?.gtaoMaterial.dispose();
    aoPass?.blendMaterial.dispose();
    for (const pass of composer.passes) pass.dispose();
    composer.dispose();
  }
  const rt = new THREE.WebGLRenderTarget(canvas.width, canvas.height, { type: THREE.HalfFloatType, samples: Q.msaa });
  composer = new EffectComposer(renderer, rt);
  // Trabajar directamente en píxeles físicos evita tamaños fraccionarios.
  composer.setPixelRatio(1);
  if (!Q.ao && !Q.bloom) {
    // Este buffer sólo recibe la conversión de color a pantalla completa.
    composer.writeBuffer.samples = 0;
    composer.writeBuffer.depthBuffer = false;
  }
  // En media reutilizamos la profundidad del RenderPass. OutputPass y la
  // corrección final intercambian los buffers dos veces, sin otra pasada 3D.
  const contacts = Q === QUALITY.media;
  const depth = contacts ? new THREE.DepthTexture(composer.readBuffer.width, composer.readBuffer.height) : null;
  if (contacts) composer.readBuffer.depthTexture = depth;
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
      if (shadowCasters) rigSwap(shadowCasters(), 'ao');
      for (const o of hide()) { saved.push([o, o.visible]); o.visible = false; }
      scene.traverseVisible((o) => { if (o.isSprite || (o.isMesh && o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending))) saved.push([o, true]); });
      for (const [o] of saved) o.visible = false;
    };
    aoPass._restoreVisibility = () => { rv(); for (const [o, v] of saved) o.visible = v; saved.length = 0; rigRestore(); };
    composer.addPass(aoPass);
  }
  if (Q.bloom) composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.32, 0.45, 2.4));
  composer.addPass(new OutputPass());
  gradePass = new ShaderPass({
    defines: contacts ? { ECO_CONTACTS: 1 } : {},
    uniforms: { tDepth: { value: null }, clipPlanes: { value: new THREE.Vector2(camera.near, camera.far) }, tDiffuse: { value: null }, uTime: { value: 0 }, uT2: { value: 0 }, uHeat: { value: 0 }, uAlt: { value: 0 }, uBlind: { value: 0 }, uOff: { value: 0 }, uDark: { value: 0 }, uVig: { value: 0.32 }, uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() }, uSat: { value: 1.1 }, uCon: { value: 1.06 }, uGrain: { value: Q.name === 'Baja' ? 0 : 0.006 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uT2, uHeat, uVig, uGrain, uSat, uCon, uAlt, uBlind, uOff, uDark; uniform vec3 uGain, uLift; varying vec2 vUv;
#ifdef ECO_CONTACTS
uniform sampler2D tDepth;
uniform vec2 clipPlanes;
float sceneDistance(vec2 uv) {
  float z = texture2D(tDepth, uv).r;
  return clipPlanes.x / max(1.e-6, 1.0 - z * (1.0 - clipPlanes.x / clipPlanes.y));
}
// El par opuesto cancela la pendiente de un plano. Descartar discontinuidades
// lejanas evita halos sobre el cielo, las hojas o el contorno de un avatar.
float contactPair(vec2 uv, vec2 delta, float depth, float radius) {
  vec2 rise = depth - vec2(sceneDistance(uv + delta), sceneDistance(uv - delta));
  vec2 horizon = rise * inversesqrt(rise * rise + radius * radius);
  horizon *= 1.0 - smoothstep(vec2(0.36), vec2(1.6), abs(rise));
  return max(0.0, horizon.x + horizon.y - 0.09);
}
float contactLight(vec2 uv) {
  float depth = sceneDistance(uv);
  if (depth > 85.0) return 1.0;
  vec2 pixel = 1.0 / vec2(textureSize(tDepth, 0));
  vec2 spread = clamp(0.23 / (pixel.y * depth), 1.1, 11.0) * pixel;
  float radius = depth * spread.y * 1.3;
  float shade = contactPair(uv, vec2(spread.x, 0.0), depth, radius)
              + contactPair(uv, vec2(0.0, spread.y), depth, radius)
              + contactPair(uv, spread * 0.41, depth, radius * 0.58)
              + contactPair(uv, spread * vec2(-0.41, 0.41), depth, radius * 0.58);
  return 1.0 - min(0.33, shade * 0.108) * (1.0 - smoothstep(45.0, 85.0, depth));
}
#endif
void main(){
  vec2 uv = vUv;
  if (uHeat > 0.001) { float k = uHeat * (1.0 - smoothstep(0.05, 0.75, vUv.y)); uv += vec2(sin(vUv.y * 95.0 + uT2 * 5.0) + sin(vUv.y * 41.0 - uT2 * 3.1) * 0.6, cos(vUv.x * 63.0 + uT2 * 4.2)) * 0.0021 * k; }
  if (uAlt > 0.001) { uv += vec2(sin(vUv.y * 23.0 + uT2 * 2.3) + sin(vUv.y * 61.0 - uT2 * 4.1) * 0.35, cos(vUv.x * 17.0 - uT2 * 1.7)) * 0.0065 * uAlt; }
  vec3 c = texture2D(tDiffuse, uv).rgb;
  if (uAlt > 0.001) {
    vec2 ab = (vUv - 0.5) * 0.012 * uAlt;
    c = vec3(texture2D(tDiffuse, uv + ab).r, c.g, texture2D(tDiffuse, uv - ab).b);
    float al = dot(c, vec3(0.299, 0.587, 0.114));
    float pulse = 0.82 + 0.18 * sin(uT2 * 2.7) * sin(uT2 * 0.9 + 1.3);
    vec3 vio = vec3(0.62, 0.16, 1.0) * pow(al, 0.85) * 1.35 + vec3(0.05, 0.0, 0.09);
    c = mix(c, vio * pulse, uAlt * 0.9);
  }
  c += vec3(0.05, 0.012, -0.02) * uHeat;
  #ifdef ECO_CONTACTS
    c *= contactLight(uv);
  #endif
  c *= uGain;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c += uLift * (1.0 - smoothstep(0.0, 0.45, l));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uCon + 0.5;
  c += vec3(0.014, 0.006, -0.012) * smoothstep(0.45, 1.0, l) + vec3(-0.008, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.35, l));
  vec2 q = (vUv - 0.5) * vec2(1.0, 0.82); float vg = smoothstep(0.18, 0.62, length(q) * 1.15); c *= 1.0 - uVig * vg * vg * 1.25;
  float g = fract(sin(dot(vUv * vec2(12.9898, 78.233) + uTime, vec2(1.0, 1.7))) * 43758.5453) - 0.5;
  c += g * uGrain;
  if (uAlt > 0.001) { float vv = smoothstep(0.12, 0.75, length(q) * 1.2); c *= 1.0 - uAlt * 0.75 * vv; c += g * 0.05 * uAlt; float fl = step(0.985, fract(sin(floor(uT2 * 9.0) * 12.9898) * 43758.5)); c *= 1.0 - fl * 0.45 * uAlt; }
  if (uOff > 0.001) { float ol = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(c, vec3(ol) * 0.42, uOff); }
  if (uDark > 0.001) c = mix(c, c * vec3(0.35, 0.2, 0.55), uDark);
  if (uBlind > 0.001) c = mix(c, vec3(1.0, 0.985, 0.94), uBlind);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
  });
  gradePass.uniforms.tDepth.value = depth;
  composer.addPass(gradePass);
  gradeCut = true;
}
let gradePass = null, heatK = 0;
export function setHeat(k) { heatK = Math.max(0, Math.min(1, k)); }
/* universo paralelo (violeta), ceguera de la bombilla, apagado y golpe de oscuridad */
const fxK = { alt: 0, blind: 0, off: 0, dark: 0 };
export function setScreenFx(k, v) { fxK[k] = Math.max(0, Math.min(1, v)); }
/* corrección de color por modo: ganancia, tinte de sombras, saturación, contraste y viñeta */
const GRADES = {
  lobby: { gain: [1.02, 1.0, 0.97], lift: [0.0, 0.004, 0.012], sat: 0.97, con: 1.04, vig: 0.34 },
  doble: { gain: [1.01, 1.0, 0.99], lift: [0.004, 0.006, 0.008], sat: 0.95, con: 1.02, vig: 0.26 },
  br: { gain: [1.0, 1.0, 0.99], lift: [-0.004, 0.0, 0.012], sat: 0.97, con: 1.06, vig: 0.36 },
  esc: { gain: [0.97, 0.998, 1.024], lift: [0.003, 0.004, 0.011], sat: 0.95, con: 1.055, vig: 0.39 },
  carrera: { gain: [1.01, 1.01, 1.0], lift: [0.0, 0.0, 0.01], sat: 1.02, con: 1.08, vig: 0.26 },
  tesoro: { gain: [1.015, 1.005, 0.965], lift: [0.012, 0.006, -0.004], sat: 0.98, con: 1.05, vig: 0.38 },
  lava: { gain: [1.09, 0.97, 0.86], lift: [0.03, 0.004, -0.012], sat: 1.06, con: 1.1, vig: 0.48 },
};
let gradeTo = GRADES.lobby, gradeCut = true;
export function setGrade(name, instant = false) { gradeTo = GRADES[name] || GRADES.br; if (instant) gradeCut = true; }
const VIVID = 1.14; /* colores más vivos, estilo dibujo animado */
function stepGrade(dt) {
  const U = gradePass.uniforms, k = gradeCut ? 1 : 1 - Math.exp(-dt * 1.6), G = gradeTo; gradeCut = false;
  U.uGain.value.x += (G.gain[0] - U.uGain.value.x) * k; U.uGain.value.y += (G.gain[1] - U.uGain.value.y) * k; U.uGain.value.z += (G.gain[2] - U.uGain.value.z) * k;
  U.uLift.value.x += (G.lift[0] - U.uLift.value.x) * k; U.uLift.value.y += (G.lift[1] - U.uLift.value.y) * k; U.uLift.value.z += (G.lift[2] - U.uLift.value.z) * k;
  U.uSat.value += (G.sat * VIVID - U.uSat.value) * k; U.uCon.value += (G.con * 1.02 - U.uCon.value) * k; U.uVig.value += (G.vig * 0.85 - U.uVig.value) * k;
}
const extraNoAO = [];
export function setNoAO(list) { extraNoAO.length = 0; extraNoAO.push(...list); }
let shadowExt = 60;
export function shadowExtent(e) {
  if (Math.abs(e - shadowExt) < 0.5) return;
  shadowExt = e; const c = sun.shadow.camera; c.left = -e; c.right = e; c.top = e; c.bottom = -e; c.far = 400 + e * 2; c.updateProjectionMatrix();
  sun.shadow.normalBias = 0.045 * (e / 60);
}
let pixelBudget = Infinity, refreshShadow = true;
function sizeRenderer() {
  const ratio = Math.min(window.devicePixelRatio || 1, Q.pr, Math.sqrt(pixelBudget / (innerWidth * innerHeight)));
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
  fx.setPR(ratio);
}
export function applyQuality(name, automatic = false) {
  if (!Object.hasOwn(QUALITY, name)) name = 'media';
  pixelBudget = Math.min(QUALITY[name].pixels, automatic ? 2560 * 1440 : Infinity);
  if (composer && qName === name) {
    // Auto · Alta y Alta manual pueden tener distinta resolución interna.
    sizeRenderer();
    composer.setSize(canvas.width, canvas.height);
    return;
  }
  qName = name; Q = QUALITY[qName];
  prepareDistantSkins();
  sizeRenderer();
  renderer.shadowMap.autoUpdate = Q !== QUALITY.baja;
  refreshShadow = true;
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  if (grass.mesh) { grass.mesh.geometry.instanceCount = Q.grass; grass.U.uPatch.value = Q.patch; }
  if (flowers.mesh) flowers.mesh.geometry.instanceCount = Math.floor(Q.grass * 0.079);
  buildComposer();
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (composer) sizeRenderer();
  renderer.setSize(innerWidth, innerHeight);
  if (composer) composer.setSize(canvas.width, canvas.height);
});

/* ---------- arranque y render ---------- */
export async function init(progress) {
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const car = loadLitoral().catch(e => console.warn('ECO: no se pudo cargar Litoral GT', e));
  const loader = new THREE.TextureLoader();
  const source = [
    ['bark', 'pine_bark'], ['hbrick', 'brick_wall_02', 0.60],
    ['plaster', 'white_plaster_02'], ['concrete', 'rough_concrete', 0.84],
    ['asphalt', 'asphalt_07', 3.64], ['vereda', 'concrete_pavement_02', .89],
    ['planks', 'wood_planks_dirt', 0.86], ['parquet', 'wooden_floor_01'],
    ['tiles', 'tiled_floor_001', 1.14], ['roof', 'roof_tiles'], ['metal', 'rusty_metal_02'],
    ['rock', 'rock_ground_02'], ['grass', 'sparse_grass', 1, false],
    ['dirt', 'grass_path_2', 1, false], ['sand', 'coast_sand_rocks_02', 1, false],
  ];
  const scans = new Map(source.map(([key, ...spec]) => [key, loadSurface(loader, ...spec).catch(() => null)]));
  const steps = [...TEX_STEPS, ['asphalt', asphaltTex], ['parquet', () => T.planks], ['roof', () => T.tiles]];
  const total = steps.length + 3;
  let n = 0;
  for (const [k, f] of steps) {
    await tick();
    const r = (scans.has(k) ? await scans.get(k) : null) || f();
    if (r && (r.map || r.nmap)) T[k] = r;
    progress(++n / total);
  }
  makeMaterials(); fx.init();
  try { await loadHumans(); } catch (e) { console.warn('ECO: no se pudieron cargar los modelos humanos, se usan maniquíes', e); }
  prepareDistantSkins();
  await car;
  await tick(); makeSky(); progress(++n / total);
  await tick(); makeTerrain(); progress(++n / total);
  await tick(); makeGrass(); makeFlowers(); makeWater(); makeHorizon(); progress(++n / total);
}
/* ---------- sombras: solo lo que puede oscurecer algo que se ve ----------
   La sombra de un objeto cae en la dirección del sol, hasta el piso. Si ese tubo
   (la esfera del objeto estirada hasta el piso) queda entero fuera de la vista de
   la cámara, la sombra no toca ningún píxel visible y no hace falta dibujarlo en el
   mapa de sombras. La prueba es conservadora: la imagen sale igual. */
let shadowCasters = null, shadowCullOn = true;
export function setShadowCasters(fn) { shadowCasters = fn; }
export function setShadowCull(v) { shadowCullOn = !!v; }
const _scFr = new THREE.Frustum(), _scM = new THREE.Matrix4(), _scS = new THREE.Sphere(), _scB = new THREE.Box3(), _scL = new THREE.Vector3(), _scHidden = [];
const SH_FLOOR = -30, SH_PAD = 1.2;
export const shadowStats = { tested: 0, skipped: 0 };
/* piso más bajo cerca de cada punto (celdas de 12 m, se calcula a medida que se necesita).
   Una sombra termina donde el rayo del sol toca el piso; usando el punto más bajo de la
   zona el largo que se calcula nunca es menor que el real. */
const SF_CELL = 12;
let sfKind = '', sfN = 0, sfMin = null;
function cellMin(i, j) {
  const k = i * sfN + j; let v = sfMin[k];
  if (v !== v) { /* NaN: todavía no calculada */
    v = Infinity; const x0 = i * SF_CELL - WORLD / 2, z0 = j * SF_CELL - WORLD / 2;
    for (let a = 0; a <= 4; a++) for (let b = 0; b <= 4; b++) v = Math.min(v, terrainH(x0 + a * SF_CELL / 4, z0 + b * SF_CELL / 4));
    sfMin[k] = v;
  }
  return v;
}
let sfNb = null;
function floorNear(x, z) {
  if (sfKind !== WORLD_KIND + WORLD) { sfKind = WORLD_KIND + WORLD; sfN = Math.ceil(WORLD / SF_CELL) + 1; sfMin = new Float32Array(sfN * sfN).fill(NaN); sfNb = new Float32Array(sfN * sfN).fill(NaN); }
  const ci = Math.floor((x + WORLD / 2) / SF_CELL), cj = Math.floor((z + WORLD / 2) / SF_CELL);
  if (ci < 1 || cj < 1 || ci >= sfN - 1 || cj >= sfN - 1) return SH_FLOOR;
  const k = ci * sfN + cj; let v = sfNb[k];
  if (v !== v) { v = Infinity; for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) v = Math.min(v, cellMin(i, j)); v -= 2; sfNb[k] = v; }
  return v;
}
export function resetShadowFloor() { sfKind = ''; }
function shadowLen(c, r) {
  const top = c.y + r, maxLen = Math.max(0, top - SH_FLOOR) / Math.max(0.1, -_scL.y);
  if (r > 9) return maxLen; /* objetos grandes: la celda de al lado no alcanza para saber dónde cae, se usa el largo máximo */
  for (let t = 5; t < maxLen; t += 5) if (top + _scL.y * t < floorNear(c.x + _scL.x * t, c.z + _scL.z * t)) return t + 5;
  return maxLen;
}
function capsuleSeen(c, r, planes) {
  const len = shadowLen(c, r);
  const ex = c.x + _scL.x * len, ey = c.y + _scL.y * len, ez = c.z + _scL.z * len;
  for (let i = 0; i < 6; i++) {
    const p = planes[i], n = p.normal;
    if (n.x * c.x + n.y * c.y + n.z * c.z + p.constant < -r && n.x * ex + n.y * ey + n.z * ez + p.constant < -r) return false;
  }
  return true;
}
function groupSphere(o) {
  const ud = o.userData;
  if (ud._shSkip) return null;
  if (!ud._shS || ud._shN !== o.children.length) {
    /* grupos con instancias o mallas animadas por huesos se mueven por dentro: no se descartan */
    let moving = false; o.traverse((q) => { if (q.isInstancedMesh || q.isSkinnedMesh || q.isPoints || (q.isMesh && q.frustumCulled === false)) moving = true; });
    if (moving) { ud._shSkip = true; return null; }
    _scB.setFromObject(o);
    if (_scB.isEmpty()) return null;
    const s = _scB.getBoundingSphere(new THREE.Sphere());
    ud._shS = s.applyMatrix4(_scM.copy(o.matrixWorld).invert()); ud._shN = o.children.length;
  }
  return _scS.copy(ud._shS).applyMatrix4(o.matrixWorld);
}
/* la cámara de este cuadro y la dirección del sol, para preguntar qué se va a dibujar */
function prepDrawTest(cam) {
  _scL.copy(sun.target.position).sub(sun.position).normalize();
  _scFr.setFromProjectionMatrix(_scM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
}
const _dtC = new THREE.Vector3();
/* 0: no se dibuja · 1: solo su sombra puede verse · 2: está en pantalla */
export function drawnSphere(x, y, z, r) {
  _dtC.set(x, y, z);
  const planes = _scFr.planes;
  let inView = true;
  for (let i = 0; i < 6; i++) { const p = planes[i]; if (p.normal.dot(_dtC) + p.constant < -r) { inView = false; break; } }
  if (inView) return 2;
  return capsuleSeen(_dtC, r + SH_PAD, planes) ? 1 : 0;
}
let rigidOn = true;
export function setRigidMerge(v) { rigidOn = !!v; }
let beforeDraw = null;
export function setBeforeDraw(fn) { beforeDraw = fn; }

/* ---------- piezas repetidas dibujadas juntas (instancias) ----------
   El botín del piso y los cofres siguen existiendo pieza por pieza (se mueven, se abren,
   se esconden igual que antes), pero no se dibujan sueltas: todas las piezas con la misma
   forma y el mismo material salen en un solo dibujo. Solo se agrupan materiales opacos o
   aditivos, donde el orden de dibujo no cambia el resultado. */
const INST_LAYER = 30, instProxies = [], instGroups = new Map();
let instOn = true;
export const instStats = { piezas: 0, dibujos: 0 };
function instOk(m) { return m && !m.isShaderMaterial && (!m.transparent || m.blending === THREE.AdditiveBlending); }
export function instancify(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.inst || o.isSprite) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (!ms.every(instOk)) return;
    o.userData.inst = true; if (instOn) o.layers.set(INST_LAYER);
    instProxies.push(o);
  });
}
export function setInstancing(on) {
  instOn = !!on;
  for (const o of instProxies) o.layers.set(instOn ? INST_LAYER : 0);
  for (const G of instGroups.values()) G.im.visible = false;
}
const _imV = new THREE.Vector3(), _matIds = new WeakMap();
let _matSeq = 1;
const matKey = (m) => { if (!Array.isArray(m)) return m.id; let k = _matIds.get(m); if (!k) { k = 'a' + _matSeq++; _matIds.set(m, k); } return k; };
function instGroup(o) {
  const ud = o.userData;
  if (ud._ikG !== o.geometry || ud._ikM !== o.material || ud._ikF !== (o.castShadow ? 1 : 0) + (o.receiveShadow ? 2 : 0) + o.renderOrder * 4) {
    ud._ikG = o.geometry; ud._ikM = o.material; ud._ikF = (o.castShadow ? 1 : 0) + (o.receiveShadow ? 2 : 0) + o.renderOrder * 4;
    ud._ik = o.geometry.id + '|' + matKey(o.material) + '|' + ud._ikF;
  }
  let G = instGroups.get(ud._ik);
  if (!G) {
    const im = new THREE.InstancedMesh(o.geometry, o.material, 16);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false; im.matrixAutoUpdate = false; im.castShadow = o.castShadow; im.receiveShadow = o.receiveShadow; im.renderOrder = o.renderOrder;
    im.count = 0; im.visible = false; im.userData.instGroup = true; scene.add(im);
    G = { im, n: 0, idle: 0 }; instGroups.set(ud._ik, G);
  }
  if (G.n >= G.im.instanceMatrix.count) { /* crece al doble */
    const old = G.im, im = new THREE.InstancedMesh(old.geometry, old.material, old.instanceMatrix.count * 2);
    im.instanceMatrix.array.set(old.instanceMatrix.array); Object.assign(im, { frustumCulled: false, matrixAutoUpdate: false, castShadow: old.castShadow, receiveShadow: old.receiveShadow, renderOrder: old.renderOrder });
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.userData.instGroup = true; scene.remove(old); old.dispose(); scene.add(im); G.im = im;
  }
  return G;
}
function attached(o) { let p = o, vis = 1; while (p) { if (!p.visible) vis = 0; if (p === scene) return vis; p = p.parent; } return -1; } /* -1: fuera de la escena; 0: oculto; 1: se ve */
function updateInstances() {
  for (const G of instGroups.values()) G.n = 0;
  if (!instOn) return;
  let used = 0;
  for (let i = instProxies.length - 1; i >= 0; i--) {
    const o = instProxies[i], a = attached(o);
    if (a !== 1) {
      /* fuera de la escena (botín levantado, mundo nuevo): se olvida enseguida, así no retiene el mundo viejo;
         si vuelve a aparecer se dibuja como una pieza común */
      if (a === -1) { o.userData.inst = false; o.layers.set(0); instProxies[i] = instProxies[instProxies.length - 1]; instProxies.pop(); }
      continue;
    }
    const g = o.geometry; if (!g) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    const mw = o.matrixWorld; _imV.copy(g.boundingSphere.center).applyMatrix4(mw);
    if (drawnSphere(_imV.x, _imV.y, _imV.z, g.boundingSphere.radius * mw.getMaxScaleOnAxis()) === 0) continue;
    const G = instGroup(o);
    G.im.instanceMatrix.array.set(mw.elements, G.n * 16); G.n++; used++;
  }
  let draws = 0;
  for (const [k, G] of instGroups) {
    const im = G.im; im.count = G.n; im.visible = G.n > 0;
    if (G.n) {
      draws++; G.idle = 0;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, G.n * 16); im.instanceMatrix.needsUpdate = true;
    } else if (++G.idle > 900) { scene.remove(im); im.dispose(); instGroups.delete(k); }
  }
  instStats.piezas = used; instStats.dibujos = draws;
}
/* cada esqueleto se calcula una sola vez por cuadro, aunque el AO vuelva a dibujar la escena */
let drawFrame = 0, inDraw = false; /* inDraw: solo dentro del cuadro del juego (los íconos y bailes de la tienda posan y dibujan varias veces seguidas) */
const _skelUpdate = THREE.Skeleton.prototype.update;
THREE.Skeleton.prototype.update = function () { if (inDraw) { if (this._ecoF === drawFrame) return; this._ecoF = drawFrame; } _skelUpdate.call(this); };
/* las matrices de toda la escena se calculan una sola vez por cuadro (antes, una vez por pasada) */
scene.matrixWorldAutoUpdate = false;
const _smRender = renderer.shadowMap.render.bind(renderer.shadowMap);
/* El AO vuelve a dibujar la escena y three.js recalculaba el mapa de sombras otra vez, idéntico y sin
   usarlo (el AO no lleva luces). Ahora se calcula una sola vez por cuadro para la misma escena y luz. */
let _smFrame = -1, _smScene = null, _smLight = null;
renderer.shadowMap.render = function (lights, sc, cam) {
  if (lights.length) {
    if (_smFrame === drawFrame && _smScene === sc && _smLight === lights[0] && sc === scene) return;
    _smFrame = drawFrame; _smScene = sc; _smLight = lights[0];
  }
  const list = shadowCullOn && shadowCasters && cam && cam.isPerspectiveCamera && lights.length ? shadowCasters() : null;
  if (list) {
    prepDrawTest(cam);
    const planes = _scFr.planes;
    let t = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o.visible || o.isInstancedMesh || o.isSkinnedMesh || o.frustumCulled === false) continue;
      const ud = o.userData;
      let S;
      if (ud.shadowR) { const k = Math.max(o.scale.x, o.scale.y, o.scale.z); _scS.center.setFromMatrixPosition(o.matrixWorld); _scS.center.y += ud.shadowY * k; _scS.radius = ud.shadowR * k; S = _scS; }
      else if (o.isMesh) { if (!o.castShadow && !o.children.length) continue; const g = o.geometry; if (!g) continue; if (!g.boundingSphere) g.computeBoundingSphere(); S = _scS.copy(g.boundingSphere).applyMatrix4(o.matrixWorld); }
      else if (o.isGroup || o.type === 'Object3D') { S = groupSphere(o); if (!S) continue; }
      else continue;
      t++;
      if (!capsuleSeen(S.center, S.radius + SH_PAD, planes)) { o.visible = false; _scHidden.push(o); }
    }
    shadowStats.tested = t; shadowStats.skipped = _scHidden.length;
  }
  if (sc === scene && shadowCasters && lights.length) rigSwap(shadowCasters(), 'sombra');
  try { _smRender(lights, sc, cam); } finally { rigRestore(); for (const o of _scHidden) o.visible = true; _scHidden.length = 0; }
};
export function render(dt, time, playerPos) {
  shaderTime.value = time;
  if (sky) { sky.position.copy(camera.position); sky.material.uniforms.time.value = time; }
  if (grass.U) grass.U.uCam.value.copy(camera.position);
  scene.fog.color.copy(FOG_BASE).lerp(FOG_STORM, stormFog);
  scene.fog.density = lerp(Q.fog, 0.012, stormFog);
  if (playerPos) followSun(playerPos);
  if (gradePass) { const U = gradePass.uniforms; U.uTime.value = (time * 7.13) % 100; U.uT2.value = time % 1000; U.uHeat.value = heatK; U.uAlt.value = fxK.alt; U.uBlind.value = fxK.blind; U.uOff.value = fxK.off; U.uDark.value = fxK.dark; stepGrade(Math.min(dt, 0.1)); }
  const cp = camera.position;
  if (Q !== QUALITY.alta) {
    // En vuelo las hojas individuales ya ocupan menos de un píxel.
    const height = cp.y - terrainH(cp.x, cp.z);
    const density = 1 - smooth(8, 32, height);
    grass.mesh.geometry.instanceCount = Math.round(Q.grass * density);
    flowers.mesh.geometry.instanceCount = Math.round(Q.grass * 0.079 * density);
  }
  if (Q === QUALITY.baja) {
    renderer.shadowMap.needsUpdate = refreshShadow;
    refreshShadow = !refreshShadow;
  }
  updateLitoral(camera, Q.farK);
  for (const m of farCull) { const bs = m.geometry.boundingSphere; m.visible = cp.distanceTo(bs.center) - bs.radius < m.userData.far * Q.farK; }
  impU.uLod.value = Q.lod;
  for (const m of lodCull) m.visible = Math.hypot(cp.x - m.userData.cx, cp.z - m.userData.cz) < Q.lod;
  drawFrame++;
  camera.updateMatrixWorld();
  prepDrawTest(camera);
  if (beforeDraw) beforeDraw();
  scene.updateMatrixWorld();
  updateInstances();
  inDraw = true;
  try { composer.render(dt); } finally { inDraw = false; }
}
export const rnd = rng;
