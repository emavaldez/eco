import * as THREE from 'three';
import * as GX from './gfx.js';
import { WORLD, ISLAND_R, MINI, POIS, PATHS, CITY, WORLD_KIND, setWorld, terrainH, splatAt, segDist } from './terrain.js';
import * as SHOP from './shop.js';

/* =========================================================
   ECO — juegos sin violencia en una isla (y una ciudad) gigante
   Modos: Battle Royale de luz · Escondite · Carrera · Tesoro · Lava
   ========================================================= */

/* ---------- utilidades ---------- */

/* ---------- utilidades ---------- */
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const weighted = (w) => { let r = Math.random() * w.reduce((s, x) => s + x, 0); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; } return w.length - 1; };
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const UP = V3(0, 1, 0);

/* ---------- datos del juego ---------- */
const RAR = [
  { n: 'Común', c: '#b4bac1', h: 0xb4bac1 },
  { n: 'Poco común', c: '#55cc5f', h: 0x55cc5f },
  { n: 'Raro', c: '#3f97f0', h: 0x3f97f0 },
  { n: 'Épico', c: '#bb66f5', h: 0xbb66f5 },
  { n: 'Legendario', c: '#f9ab2a', h: 0xf9ab2a },
  { n: 'Ultra', c: '#8fe3ff', h: 0x8fe3ff },
  { n: 'SECRETO', c: '#ff2b4e', h: 0xff2b4e },
  { n: '???', c: '#ff5cf0', h: 0xff5cf0 },
];
const rarSpan = (r, txt) => `<span class="${r === 7 ? 'rq' : r === 6 ? 'rs' : ''}" style="color:${RAR[r].c}">${txt}</span>`;
/* objetos: ninguno sirve para lastimar a nadie, solo para moverse, esconderse o encontrar */
const GADGETS = {
  turbo: { n: 'Zapatillas Turbo', s: 'Turbo', rar: 0, uses: 2, dur: 6, d: 'Corrés mucho más rápido durante 6 s' },
  impulso: { n: 'Resorte', s: 'Resorte', rar: 1, uses: 3, d: 'Un salto enorme; después planeás' },
  garfio: { n: 'Lanzagarfio', s: 'Garfio', rar: 2, uses: 5, d: 'Engancha y te lleva hacia donde apuntes' },
  radar: { n: 'Radar', s: 'Radar', rar: 2, uses: 2, dur: 8, d: 'Muestra a los demás jugadores cercanos durante 8 s' },
  senuelo: { n: 'Señuelo', s: 'Señuelo', rar: 3, uses: 2, d: 'Una copia de holograma tuya sale corriendo y distrae' },
  capa: { n: 'Capa de Invisibilidad', s: 'Capa', rar: 3, uses: 1, dur: 10, d: 'Casi invisible durante 10 s' },
  disfraz: { n: 'Disfraz de Objeto', s: 'Disfraz', rar: 3, uses: 1, d: 'Te convertís en un objeto; clic de nuevo para volver' },
  escudo: { n: 'Burbuja', s: 'Burbuja', rar: 4, uses: 1, dur: 10, d: 'Nada te afecta: ni la tormenta, ni la lava, ni que te atrapen' },
  jetpack: { n: 'Jetpack', s: 'Jetpack', rar: 4, uses: 1, dur: 9, d: 'Mantené Espacio para volar durante 9 s' },
  alas: { n: 'Alas de Eco', s: 'Alas', rar: 5, uses: 1, dur: 16, d: 'Vuelo libre 16 s: Espacio sube, Shift acelera' },
};
const GKEYS = Object.keys(GADGETS);
const MATS = [
  { k: 'wood', n: 'Madera', hp: 150, col: 0xc89058 },
  { k: 'stone', n: 'Piedra', hp: 280, col: 0xa7adb2 },
  { k: 'metal', n: 'Metal', hp: 450, col: 0x7d8c9c },
];
const YIELD = { wood: 12, stone: 12, metal: 15 };

const G = 4, GRAV = 26, MAX_LUZ = 100, LUZ_CAP = 150, WATER_Y = 0.25, SWIM_DEPTH = 1.35, SWIM_Y = -0.5, TAG_R = 2.6;
const PHASES = [
  { nr: 330, wait: 75, shrink: 50, dps: 1 },
  { nr: 200, wait: 55, shrink: 40, dps: 1.5 },
  { nr: 120, wait: 45, shrink: 32, dps: 2.5 },
  { nr: 65, wait: 35, shrink: 26, dps: 3.5 },
  { nr: 32, wait: 28, shrink: 22, dps: 5 },
  { nr: 12, wait: 20, shrink: 16, dps: 6 },
  { nr: 0, wait: 12, shrink: 16, dps: 8 },
];
/* los cinco modos de juego */
const MODES = {
  br: { n: 'Battle Royale', sub: 'Último en brillar', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'radar', 'senuelo', 'capa', 'escudo', 'jetpack', 'alas'], build: true, tag: true },
  esc: { n: 'Escondite', sub: '100 jugadores en la ciudad', world: 'ciudad', gad: ['turbo', 'impulso', 'garfio', 'radar', 'senuelo', 'capa', 'disfraz', 'escudo'], build: false, tag: true },
  carrera: { n: 'Carrera de Ecos', sub: 'Aros por toda la isla', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'alas', 'jetpack'], build: false, tag: false },
  tesoro: { n: 'Caza del Tesoro', sub: 'El que junta más monedas', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'radar', 'jetpack', 'alas', 'capa'], build: false, tag: false },
  lava: { n: 'El Piso es Lava', sub: 'Subí o te quemás los pies', world: 'isla', gad: ['impulso', 'garfio', 'jetpack', 'alas', 'escudo', 'turbo'], build: true, tag: false },
};
const NAMES = ['Lu_22', 'ElTano', 'Mati77', 'CamiGG', 'NahueGG', 'Juli.exe', 'RoLuz', 'Agus2010', 'LaRusa', 'TomiPro', 'Vale_x', 'Fran99', 'Santi.zip', 'AbrilGG', 'Bauti_7', 'MicaY', 'Pipa', 'Maite.ok', 'Joaco', 'Delfi.gg', 'Nacho_10', 'Sol.exe', 'Gonza77', 'Pili_x', 'Facu.zip', 'Ema_Pro', 'Lara22', 'Thiago_7', 'Brenda.ok'];
{
  const base = ['Lauti', 'Valen', 'Sofi', 'Benja', 'Uma', 'Isa', 'Teo', 'Martu', 'Coti', 'Feli', 'Juana', 'Pedro', 'Simón', 'Bruno', 'Ciro', 'Male', 'Guada', 'Tincho', 'Leo', 'Mora', 'Zoe', 'Dante', 'Nico', 'Rocío', 'Fede', 'Lola', 'Manu', 'Jaz', 'Kevo', 'Ramiro', 'Aye', 'Pato', 'Lucho', 'Flor', 'Iara', 'Gaspi', 'Milo', 'Emi', 'Romi', 'Toto'];
  const suf = ['_22', 'GG', '.exe', '77', 'Pro', '_x', '99', '.zip', '10', '.ok', '_7', 'XD', '_ar', '.gg', '2011', 'Z'];
  let i = 0; while (NAMES.length < 99) { const n = base[i % base.length] + suf[(i * 7 + Math.floor(i / base.length)) % suf.length]; if (!NAMES.includes(n)) NAMES.push(n); i++; }
}
const N_BOTS = NAMES.length;
const CHEST_T = [
  { n: 'común', c: '#e9c98a', glow: 0xffc040, w: [0.45, 0.35, 0.15, 0.05, 0, 0], extra: 0.25 },
  { n: 'raro', c: '#3f97f0', glow: 0x3f97f0, w: [0.08, 0.3, 0.42, 0.17, 0.03, 0], extra: 0.4 },
  { n: 'épico', c: '#bb66f5', glow: 0xbb66f5, w: [0, 0.08, 0.35, 0.44, 0.12, 0.01], extra: 0.6 },
  { n: 'legendario', c: '#f9ab2a', glow: 0xf9ab2a, w: [0, 0, 0.12, 0.44, 0.38, 0.06], extra: 1 },
  { n: 'ultra', c: '#8fe3ff', glow: 0x8fe3ff, w: [0, 0, 0, 0.2, 0.45, 0.35], extra: 1 },
  { n: 'SECRETO', c: '#ff2b4e', glow: 0xff2b4e, w: [0, 0, 0, 0, 0.3, 0.7], extra: 1 },
  { n: '???', c: '#ff5cf0', glow: 0xff5cf0, w: [0, 0, 0, 0, 0, 1], extra: 1 },
];
const randTier = (bonus = 0) => weighted([Math.max(0.1, 0.55 - bonus * 0.2), 0.27, 0.13 + bonus * 0.12, 0.05 + bonus * 0.08, 0.012 + bonus * 0.03]);
/* personalidades de los Ecos rivales */
const PERS = {
  cazador: { label: 'cazador', tag: 0.9, build: 0.3, greed: 0.5, speed: 1 },
  juntador: { label: 'juntador', tag: 0.25, build: 0.3, greed: 1, speed: 0.97 },
  constructor: { label: 'constructor', tag: 0.4, build: 0.9, greed: 0.6, speed: 0.95 },
  equilibrado: { label: 'equilibrado', tag: 0.55, build: 0.45, greed: 0.7, speed: 0.98 },
  cauteloso: { label: 'cauteloso', tag: 0.2, build: 0.6, greed: 0.8, speed: 0.96 },
};
const PERS_ORDER = ['cazador', 'equilibrado', 'constructor', 'juntador', 'cauteloso'];
const CAR_COLS = [0x8c1c1c, 0x1d3f73, 0xd8d8d2, 0x2b2d30, 0x6b6f73, 0x2f5a3a, 0xb59a5a, 0x7a2e1e];
const ECO_PAL = { body: 's', female: false, glider: 0x46f2e2 };

/* ---------- render ---------- */
const camera = GX.camera;
const blimpMesh = GX.makeBlimp(); blimpMesh.visible = false; GX.scene.add(blimpMesh);
const RING = new THREE.RingGeometry(0.5, 0.78, 32);
const BEAM = new THREE.CylinderGeometry(0.06, 0.06, 6, 8, 1, true);
const ringMats = RAR.map((r) => new THREE.MeshBasicMaterial({ color: r.h, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
let rainbowT = 0; const RAINBOW_MATS = [];
let secretSpots = [], mythic = null, mythicForce = false, timeScale = 1, slowT = 0;
const beamMats = RAR.map((r) => new THREE.MeshBasicMaterial({ color: r.h, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
RAINBOW_MATS.push(ringMats[7], beamMats[7]);
const glowMats = new Map();
function glowSprite(hex, size, op = 0.6) {
  const k = hex + ':' + op; let m = glowMats.get(k);
  if (!m) { m = new THREE.SpriteMaterial({ map: GX.T.soft, color: hex, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }); glowMats.set(k, m); if (hex === 0xff5cf0) RAINBOW_MATS.push(m); }
  const s = new THREE.Sprite(m); s.scale.setScalar(size); return s;
}
const PROXY_MAT = new THREE.MeshBasicMaterial();
const BOXG = new THREE.BoxGeometry(1, 1, 1);
const PBOX = new THREE.BoxGeometry(1, 1, 1), PCYL = new THREE.CylinderGeometry(1, 1, 1, 8), PSPH = new THREE.SphereGeometry(1, 10, 8);
function proxy(geo, x, y, z, sx, sy, sz, ry = 0) { const m = new THREE.Mesh(geo, PROXY_MAT); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.y = ry; m.updateMatrixWorld(true); return m; }
const CHUTE = GX.mergeColored([[new THREE.SphereGeometry(2.4, 24, 10, 0, Math.PI * 2, 0, 1.1), null, 0xe8463c]]);
const glowMat = (() => { const projMat = new Map(); return (hex) => { let m = projMat.get(hex); if (!m) { m = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }); projMat.set(hex, m); } return m; }; })();
const SHELL_COLS = [0xff3b3b, 0xff9a1f, 0xffe23a, 0x3dff6e, 0x34c6ff, 0x7a5cff, 0xff4fd8];
const SPH = new THREE.SphereGeometry(1, 12, 8);
const PILLAR = new THREE.CylinderGeometry(0.45, 0.45, 1, 14, 1, true); PILLAR.translate(0, 0.5, 0);
const HALO = new THREE.TorusGeometry(0.85, 0.025, 6, 40);
const PILLAR_MS = new THREE.MeshBasicMaterial({ color: 0xff2b4e, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
const PILLAR_MQ = new THREE.MeshBasicMaterial({ color: 0xff5cf0, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
const PILLAR_GOLD = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
const BUBBLE = new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, iridescence: 1, iridescenceIOR: 1.3, depthWrite: false, side: THREE.DoubleSide });

/* ---------- estado ---------- */
let world = null, solids = [], rayMeshes = [], camMeshes = [], pieces = new Map(), chests = [], loot = [], foots = [], REG = [], regGrid = new Map();
let everyone = [], bots = [], clones = [], decoys = [], player = null;
let state = 'menu', paused = false, time = 0, worldUsed = false, matchOver = false, endTimer = -1, result = null;
let mode = 'br', builtKind = '', escRole = 'auto', raceTrack = 'isla';
let yaw = 0, pitch = -0.2, camDist = 4.2, ecoE = 0, storm = null, blimp = null, bigMap = false, menuAng = 0;
let stats = null, hudT = 0, landedAnnounced = false, aliveAnnounced = {};
let terrainHoles = [], underRects = [];
let rafts = [], drops = [], raftHit = null;
let hideSpots = [], bushSpots = [], lobby = null, lavaY = -99, race = null, hs = null, lava = null, tesoro = null;
const keys = {};
let mouseDown = false, mouseEdge = false, locked = false, fallbackLook = false;
const camPos = V3(0, 60, 200), camFwd = V3(0, 0, -1);
const ray = new THREE.Raycaster();
const tmpA = V3(), tmpB = V3();

/* ---------- sólidos (colisión y disparos) ---------- */
const GRID = 16;
let grid = new Map();
const NEAR = [];
const gkey = (i, j) => (i + 2048) * 4096 + (j + 2048);
function gridAdd(s) {
  let x0, x1, z0, z1;
  if (s.kind === 'circle') { x0 = s.x - s.r; x1 = s.x + s.r; z0 = s.z - s.r; z1 = s.z + s.r; }
  else if (s.kind === 'box') { x0 = s.minX; x1 = s.maxX; z0 = s.minZ; z1 = s.maxZ; }
  else { x0 = s.cx * G; x1 = x0 + G; z0 = s.cz * G; z1 = z0 + G; }
  for (let i = Math.floor(x0 / GRID); i <= Math.floor(x1 / GRID); i++) for (let j = Math.floor(z0 / GRID); j <= Math.floor(z1 / GRID); j++) {
    const k = gkey(i, j); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(s);
  }
}
function nearSolids(x, z) {
  NEAR.length = 0;
  const i0 = Math.floor(x / GRID), j0 = Math.floor(z / GRID);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const a = grid.get(gkey(i, j)); if (a) for (const s of a) if (s.alive) NEAR.push(s); }
  return NEAR;
}
function addSolid(s, meshes) {
  s.alive = true; s.meshes = meshes;
  for (const m of meshes) { m.userData.solid = s; rayMeshes.push(m); }
  solids.push(s); gridAdd(s); return s;
}
const camAdd = (m) => { m.userData.cam = true; camMeshes.push(m); };
let rStamp = 0; const RLIST = [];
function rayList(o, d, far, camOnly = false) {
  RLIST.length = 0; rStamp++;
  let i = Math.floor(o.x / GRID), j = Math.floor(o.z / GRID);
  const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, ax = Math.abs(d.x), az = Math.abs(d.z);
  const tdx = ax > 1e-9 ? GRID / ax : Infinity, tdz = az > 1e-9 ? GRID / az : Infinity;
  let tmx = ax > 1e-9 ? (sx > 0 ? (i + 1) * GRID - o.x : o.x - i * GRID) / ax : Infinity;
  let tmz = az > 1e-9 ? (sz > 0 ? (j + 1) * GRID - o.z : o.z - j * GRID) / az : Infinity;
  for (let n = 0; n < 600; n++) {
    const a = grid.get(gkey(i, j));
    if (a) for (const s of a) { if (!s.alive || s._rs === rStamp) continue; s._rs = rStamp; for (const m of s.meshes) if (!camOnly || m.userData.cam) RLIST.push(m); }
    if (tmx > far && tmz > far) break;
    if (tmx < tmz) { tmx += tdx; i += sx; } else { tmz += tdz; j += sz; }
  }
  return RLIST;
}
/* regiones interiores (para que la IA use puertas y escaleras) */
function regAdd(r) {
  r.id = REG.length; REG.push(r);
  for (let i = Math.floor(r.minX / GRID); i <= Math.floor(r.maxX / GRID); i++) for (let j = Math.floor(r.minZ / GRID); j <= Math.floor(r.maxZ / GRID); j++) { const k = gkey(i, j); let a = regGrid.get(k); if (!a) regGrid.set(k, (a = [])); a.push(r); }
}
function regionAt(x, y, z) {
  const a = regGrid.get(gkey(Math.floor(x / GRID), Math.floor(z / GRID))); if (!a) return null;
  let best = null;
  for (const r of a) if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ && y >= r.minY && y <= r.maxY && (!best || r.path.length > best.path.length)) best = r;
  return best;
}
function navPoint(b, gx, gy, gz) {
  const A = regionAt(b.pos.x, b.pos.y + 0.1, b.pos.z), Bq = regionAt(gx, gy + 0.1, gz);
  if (A === Bq) { b.nav = null; return null; }
  const key = (A ? A.id : -1) * 100000 + (Bq ? Bq.id : -1);
  let nv = b.nav;
  if (!nv || nv.key !== key) {
    const pa = A ? A.path : [], pb = Bq ? Bq.path : [];
    let k = 0; while (k < pa.length && k < pb.length && pa[k] === pb[k]) k++;
    const list = [];
    for (let i = pa.length - 1; i >= k; i--) list.push(pa[i]);
    for (let i = k; i < pb.length; i++) list.push(pb[i]);
    nv = b.nav = { key, list, i: 0 };
  }
  while (nv.i < nv.list.length) { const w = nv.list[nv.i]; if (Math.hypot(w.x - b.pos.x, w.z - b.pos.z) < 1.0 && Math.abs(w.y - b.pos.y) < 2.2) nv.i++; else break; }
  return nv.i < nv.list.length ? nv.list[nv.i] : null;
}
function removeSolid(s) {
  if (!s.alive) return;
  s.alive = false;
  for (const m of s.meshes) { const i = rayMeshes.indexOf(m); if (i >= 0) rayMeshes.splice(i, 1); const j = camMeshes.indexOf(m); if (j >= 0) camMeshes.splice(j, 1); }
  if (s.vis) for (const r of s.vis) r.b.hide(r);
  if (s.obj && s.obj.parent) s.obj.parent.remove(s.obj);
  if (s.key) pieces.delete(s.key);
}
function rampSurface(s, x, z) {
  const lx = x - s.cx * G, lz = z - s.cz * G;
  if (lx < 0 || lx > G || lz < 0 || lz > G) return null;
  const t = s.fx === 1 ? lx / G : s.fx === -1 ? 1 - lx / G : s.fz === 1 ? lz / G : 1 - lz / G;
  return s.baseY + 4 * t;
}
function groundHeight(x, z, fy) {
  const th = terrainH(x, z), noT = underground(x, z, fy, th);
  let g = noT ? -80 : th < WATER_Y - SWIM_DEPTH ? SWIM_Y : th;
  for (const s of nearSolids(x, z)) {
    if (s.kind === 'box') {
      if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ && fy >= s.maxY - 0.75 && s.maxY > g) g = s.maxY;
    } else if (s.kind === 'ramp') {
      const y = rampSurface(s, x, z);
      if (y !== null && fy >= y - 1.1 && y > g) g = y;
    } else if (s.kind === 'circle' && s.top < 60) {
      const dx = x - s.x, dz = z - s.z;
      if (dx * dx + dz * dz < (s.r * 0.75) ** 2 && fy >= s.top - 0.6 && s.top > g) g = s.top;
    }
  }
  raftHit = null;
  for (const R of rafts) { if (R.fall) continue; const dx = x - R.x, dz = z - R.z; if (dx * dx + dz * dz < R.r2 && fy >= R.top - 0.75 && R.top > g) { g = R.top; raftHit = R; } }
  return g;
}
function collide(c) {
  const R = 0.45, fy = c.pos.y;
  for (const s of nearSolids(c.pos.x, c.pos.z)) {
    if (s.kind === 'circle') {
      const dx = c.pos.x - s.x, dz = c.pos.z - s.z, rr = s.r + R;
      if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && fy < s.top - 0.4) { const d = Math.sqrt(d2) || 0.001; c.pos.x = s.x + (dx / d) * rr; c.pos.z = s.z + (dz / d) * rr; }
    } else if (s.kind === 'box') {
      if (fy >= s.maxY - 0.75 || fy + 1.8 <= s.minY) continue;
      if (c.pos.x < s.minX - R || c.pos.x > s.maxX + R || c.pos.z < s.minZ - R || c.pos.z > s.maxZ + R) continue;
      const qx = clamp(c.pos.x, s.minX, s.maxX), qz = clamp(c.pos.z, s.minZ, s.maxZ);
      const dx = c.pos.x - qx, dz = c.pos.z - qz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); c.pos.x = qx + (dx / d) * R; c.pos.z = qz + (dz / d) * R; }
      else {
        const l = c.pos.x - s.minX, r = s.maxX - c.pos.x, b = c.pos.z - s.minZ, f = s.maxZ - c.pos.z, m = Math.min(l, r, b, f);
        if (m === l) c.pos.x = s.minX - R; else if (m === r) c.pos.x = s.maxX + R; else if (m === b) c.pos.z = s.minZ - R; else c.pos.z = s.maxZ + R;
      }
    }
  }
}
/* ---------- mundo ---------- */
let B = null;
const makeGadget = (type) => ({ kind: 'g', type, rar: GADGETS[type].rar, uses: GADGETS[type].uses });
function gadgetOfRarity(r, set = MODES[mode].gad) {
  for (let q = Math.min(r, 5); q >= 0; q--) { const c = set.filter((k) => GADGETS[k].rar === q); if (c.length) return makeGadget(pick(c)); }
  return makeGadget(pick(set));
}
function randLootItem(source = 'floor', tier = 0) {
  const w = source === 'supply' ? [0, 0, 0.2, 0.42, 0.28, 0.1] : source === 'chest' ? CHEST_T[tier].w : [0.5, 0.3, 0.14, 0.05, 0.01, 0.002];
  return gadgetOfRarity(weighted(w));
}

/* ---------- monedas, orbes de luz y cajas sorpresa (instanciados: miles sin costo) ---------- */
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _s4 = V3(), _p4 = V3(), _e4 = new THREE.Euler();
class Field {
  constructor(kind, geo, mat, cap, opt = {}) {
    this.kind = kind; this.cap = cap; this.items = []; this.grid = new Map();
    this.mesh = new THREE.InstancedMesh(geo, mat, cap); this.mesh.count = 0; this.mesh.frustumCulled = false;
    this.mesh.castShadow = !!opt.shadow; this.mesh.receiveShadow = false;
    this.r = opt.r ?? 1.3; this.spin = opt.spin ?? 2.2; this.bob = opt.bob ?? 0.12; this.h = opt.h ?? 0.9; this.size = opt.size ?? 1; this.resp = opt.resp ?? 0;
    world.add(this.mesh);
  }
  add(x, y, z, val = 1, extra) {
    if (this.items.length >= this.cap) return null;
    const it = Object.assign({ x, y, z, val, alive: true, i: this.items.length, ph: Math.random() * 6.28, t: 0 }, extra);
    this.items.push(it);
    const k = gkey(Math.floor(x / GRID), Math.floor(z / GRID)); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(it);
    this.mesh.count = this.items.length; return it;
  }
  near(x, z, r, fn) {
    const i0 = Math.floor((x - r) / GRID), i1 = Math.floor((x + r) / GRID), j0 = Math.floor((z - r) / GRID), j1 = Math.floor((z + r) / GRID);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.grid.get(gkey(i, j)); if (a) for (const it of a) if (it.alive && fn(it) === false) return; }
  }
  nearest(x, z, r) { let best = null, bd = r * r; this.near(x, z, r, (it) => { const d = (it.x - x) ** 2 + (it.z - z) ** 2; if (d < bd) { bd = d; best = it; } }); return best; }
  take(it) { it.alive = false; it.t = it.gran ? 0 : this.resp; }
  update(dt, t) {
    const m = this.mesh;
    for (const it of this.items) {
      if (!it.alive) {
        if (this.resp > 0 && it.t > 0) { it.t -= dt; if (it.t <= 0) it.alive = true; }
        if (!it.alive) { _m4.makeScale(0, 0, 0); m.setMatrixAt(it.i, _m4); continue; }
      }
      const s = this.size * (it.big || 1);
      _e4.set(0, t * this.spin + it.ph, 0); _q4.setFromEuler(_e4);
      _p4.set(it.x, it.y + this.h * (it.big || 1) + Math.sin(t * 2.4 + it.ph) * this.bob, it.z); _s4.set(s, s, s);
      _m4.compose(_p4, _q4, _s4); m.setMatrixAt(it.i, _m4);
    }
    m.instanceMatrix.needsUpdate = true;
  }
}
let coinF = null, orbF = null, boxF = null;
function makeFields() {
  coinF = new Field('coin', GX.itemGeo({ kind: 'coin' }), GX.M.weapon, 2600, { r: 1.4, size: 2.4, h: 0.85, spin: 2.6, shadow: true });
  orbF = new Field('orb', GX.itemGeo({ kind: 'orb' }), GX.M.weapon, 900, { r: 1.5, size: 2.6, h: 1.0, spin: 1.4, bob: 0.2 });
  boxF = new Field('box', GX.itemGeo({ kind: 'caja' }), GX.M.weapon, 160, { r: 1.7, size: 2.2, h: 1.2, spin: 1.1, resp: 7, shadow: true });
}
const fields = () => [coinF, orbF, boxF];

/* ---------- mundo ---------- */
function newBatches() {
  return {
    plaster: new GX.Batch(GX.M.plaster, { uv: 0.5 }), concrete: new GX.Batch(GX.M.concrete, { uv: 0.5 }), glass: new GX.Batch(GX.M.glass, { cast: false, far: 650 }),
    paintFlat: new GX.Batch(GX.M.paintFlat, { far: 270 }), wood: new GX.Batch(GX.M.wood, { uv: 0.6, far: 420 }), plastic: new GX.Batch(GX.M.plastic, { far: 210 }),
    carPaint: new GX.Batch(GX.M.carPaint, { far: 520 }), rubber: new GX.Batch(GX.M.rubber, { far: 260 }), chrome: new GX.Batch(GX.M.chrome, { far: 260 }),
    bark: new GX.Batch(GX.M.bark, { uv: 0.8 }), leaves: new GX.Batch(GX.M.leaves),
    tbark: new GX.Batch(GX.M.bark, { uv: 0.8, chunk: GX.TREE_CELL, lod: 'near' }), tleaves: new GX.Batch(GX.M.leaves, { chunk: GX.TREE_CELL, lod: 'near' }), timp: new GX.Batch(GX.M.timp, { cast: false, fc: false }), rock: new GX.Batch(GX.M.rock, { uv: 0.55 }),
    tiles: new GX.Batch(GX.M.tiles), art: new GX.Batch(GX.M.art, { far: 220 }), asphalt: new GX.Batch(GX.M.asphalt), vereda: new GX.Batch(GX.M.vereda, { uv: 0.625 }), glow: new GX.Batch(GX.M.glowV, { cast: false, far: 460 }), winGlow: new GX.Batch(GX.M.winGlow, { cast: false, recv: false, far: 900 }), lpool: new GX.Batch(GX.M.lpool, { cast: false, recv: false, far: 260 }), glassT: new GX.Batch(GX.M.glassT, { cast: false, recv: false, far: 240 }), hbrick: new GX.Batch(GX.M.hbrick, { uv: 0.83 }), wire: new GX.Batch(GX.M.wire, { recv: false, far: 320 }),
  };
}
let bushGrid = new Map(), noGrass = [], yards = [];
function addBushSpot(x, y, z, s) { GX.addBush(B, x, y, z, s); const q = { x, y, z, kind: 'arbusto' }; bushSpots.push(q); const k = gkey(Math.floor(x / GRID), Math.floor(z / GRID)); let a = bushGrid.get(k); if (!a) bushGrid.set(k, (a = [])); a.push(q); }
function inBush(c) { const a = bushGrid.get(gkey(Math.floor(c.pos.x / GRID), Math.floor(c.pos.z / GRID))); if (!a) return false; for (const q of a) if (Math.abs(q.x - c.pos.x) < 1.1 && Math.abs(q.z - c.pos.z) < 1.1 && Math.abs(q.y - c.pos.y) < 1.5) return true; return false; }
function buildWorld(kind = 'isla') {
  if (world) { GX.scene.remove(world); if (B) for (const b of Object.values(B)) b.dispose(); for (const f of fields()) if (f) f.mesh.dispose(); }
  if (kind !== WORLD_KIND || !builtKind) { setWorld(kind); GX.setWorldTerrain(); }
  builtKind = kind;
  world = new THREE.Group(); GX.scene.add(world);
  solids = []; rayMeshes = []; camMeshes = []; pieces = new Map(); chests = []; loot = []; foots = []; REG = []; regGrid = new Map(); secretSpots = [];
  hideSpots = []; bushSpots = []; bushGrid = new Map(); noGrass = []; yards = []; lobby = null; terrainHoles = []; underRects = [];
  B = newBatches();
  grid = new Map();
  makeFields();
  if (kind === 'ciudad') buildCity(); else buildIslandWorld();
  buildYards();
  if (kind !== 'ciudad') addPathTracks();
  for (const b of Object.values(B)) b.build(world);
  GX.setNoAO([...B.leaves.meshes, ...B.tleaves.meshes, ...B.timp.meshes, ...B.glass.meshes]);
  GX.setGrassHouses([...foots, ...noGrass, ...solids.filter((s) => s.res === 'metal')]);
  GX.setLava(false);
  GX.setTerrainHoles(terrainHoles);
  drawMapBase();
  worldUsed = false;
}

/* ---------- sótano: en las escaleras abiertas y bajo tierra no cuenta el terreno ---------- */
function underground(x, z, fy, th = terrainH(x, z)) {
  for (const r of terrainHoles) if (x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) return true;
  if (fy < th - 0.6) for (const r of underRects) if (x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) return true;
  return false;
}
function mansionGrounds(cx, y, cz) {
  const R = GX.addMansionGrounds(B, cx, y, cz);
  addKitSolids(R.solids); for (const r of R.regions) regAdd(r);
  terrainHoles.push(...R.holes); underRects.push(...R.unders);
  for (const h of R.holes) noGrass.push({ minX: h.minX - 0.6, maxX: h.maxX + 0.6, minZ: h.minZ - 0.6, maxZ: h.maxZ + 0.6 });
  noGrass.push({ minX: cx - 30, maxX: cx - 18, minZ: cz - 14.5, maxZ: cz - 3.5 }, { minX: cx + 17.6, maxX: cx + 29.9, minZ: cz - 15.9, maxZ: cz - 1.1 }, { minX: cx + 3.5, maxX: cx + 6, minZ: cz - 11.7, maxZ: cz - 10 });
  for (const P of R.pools) { const m = new THREE.Mesh(new THREE.PlaneGeometry(P.maxX - P.minX, P.maxZ - P.minZ), GX.M.pool); m.rotation.x = -Math.PI / 2; m.position.set((P.minX + P.maxX) / 2, P.level, (P.minZ + P.maxZ) / 2); m.renderOrder = 2; m.receiveShadow = true; world.add(m); }
  const sp = R.spots.slice();
  if (sp[0]) { addChest(sp[0].x, sp[0].z, 'chest', rand(0, 6.28), 3, sp[0].y); sp.shift(); }
  if (sp[1]) { addChest(sp[1].x, sp[1].z, 'chest', rand(0, 6.28), 2, sp[1].y); sp.splice(1, 1); }
  for (const q of sp) hideSpots.push({ ...q, kind: 'mansión' });
  secretSpots.push({ x: cx - 9, y: y - 3.4, z: cz - 6.3, rot: Math.PI / 2, name: 'el pasadizo secreto', fixed: true });
}

/* ---------- patios traseros: cerco de madera con puerta, parrilla, pileta y tendedero ---------- */
function yardPt(Y, u, v) { return { x: Y.cx + Y.lx * u + Y.bx * v, z: Y.cz + Y.lz * u + Y.bz * v }; }
function buildYards() {
  const depth = WORLD_KIND === 'ciudad' ? 2.9 : 3.8;
  for (const Y0 of yards) {
    const f = Y0.foot, nx = Y0.nx, nz = Y0.nz;
    const Y = { y: Y0.y, bx: -nx, bz: -nz, lx: nz ? 1 : 0, lz: nx ? 1 : 0 };
    if (nz) { Y.cx = (f.minX + f.maxX) / 2; Y.cz = nz > 0 ? f.minZ : f.maxZ; Y.wh = (f.maxX - f.minX) / 2; }
    else { Y.cx = nx > 0 ? f.minX : f.maxX; Y.cz = (f.minZ + f.maxZ) / 2; Y.wh = (f.maxZ - f.minZ) / 2; }
    if (Y.wh < 3.4 || Math.random() < 0.15) continue;
    const pts = [yardPt(Y, -Y.wh, 0.25), yardPt(Y, Y.wh, 0.25), yardPt(Y, -Y.wh, depth), yardPt(Y, Y.wh, depth), yardPt(Y, 0, depth / 2), yardPt(Y, -Y.wh / 2, depth), yardPt(Y, Y.wh / 2, depth)];
    const R = { minX: Math.min(...pts.map((q) => q.x)), maxX: Math.max(...pts.map((q) => q.x)), minZ: Math.min(...pts.map((q) => q.z)), maxZ: Math.max(...pts.map((q) => q.z)) };
    if (foots.some((o) => o !== f && o.minX < R.maxX + 0.4 && o.maxX > R.minX - 0.4 && o.minZ < R.maxZ + 0.4 && o.maxZ > R.minZ - 0.4)) continue;
    if (pts.some((q) => { const h = terrainH(q.x, q.z); return h < 0.7 || Math.abs(h - Y.y) > 0.45; })) continue;
    const hit = (s) => (s.kind === 'circle' ? s.x > R.minX - s.r && s.x < R.maxX + s.r && s.z > R.minZ - s.r && s.z < R.maxZ + s.r : s.kind === 'box' && !s.piece && s.maxY > Y.y + 0.4 && s.minX < R.maxX && s.maxX > R.minX && s.minZ < R.maxZ && s.maxZ > R.minZ);
    if (pts.some((q) => nearSolids(q.x, q.z).some(hit))) continue;
    yardItems(Y, depth); Y0.built = yardPt(Y, 0, depth / 2); Y0.back = { x: Y.bx, z: Y.bz };
  }
}
function yardItems(Y, depth) {
  const y = Y.y, wh = Y.wh, wood = pick([0x8a6a48, 0x6b4a32, 0x9a7a52, 0x5a4a3a, 0xd8d0c0]), ry = Math.atan2(Y.bx, Y.bz);
  const fenceSeg = (u0, v0, u1, v1) => {
    const a = yardPt(Y, u0, v0), b = yardPt(Y, u1, v1), L = Math.hypot(b.x - a.x, b.z - a.z), ang = Math.atan2(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 1.25));
    if (L < 0.2) return;
    for (let i = 0; i < n; i++) { const tm = (i + 0.5) / n; B.wood.add(BOXG, GX.mtx(lerp(a.x, b.x, tm), y + 0.6, lerp(a.z, b.z, tm), 0, ang, 0, 0.04, 1.08, L / n - 0.03), wood, 0.6); }
    for (let i = 0; i <= n; i++) B.wood.add(BOXG, GX.mtx(lerp(a.x, b.x, i / n), y + 0.62, lerp(a.z, b.z, i / n), 0, ang, 0, 0.1, 1.24, 0.1), 0x5a4030, 0.6);
    B.wood.add(BOXG, GX.mtx((a.x + b.x) / 2, y + 1.17, (a.z + b.z) / 2, 0, ang, 0, 0.07, 0.06, L), 0x5a4030, 0.6);
    addSolid({ kind: 'box', minX: Math.min(a.x, b.x) - 0.07, maxX: Math.max(a.x, b.x) + 0.07, minZ: Math.min(a.z, b.z) - 0.07, maxZ: Math.max(a.z, b.z) + 0.07, minY: y - 0.5, maxY: y + 1.16, res: 'wood', hp: 220 }, [proxy(PBOX, (a.x + b.x) / 2, y + 0.6, (a.z + b.z) / 2, Math.abs(b.x - a.x) + 0.12, 1.16, Math.abs(b.z - a.z) + 0.12)]);
  };
  const gs = Math.random() < 0.5 ? 1 : -1;
  fenceSeg(-gs * wh, 0.05, -gs * wh, depth); fenceSeg(-wh, depth, wh, depth);
  fenceSeg(gs * wh, 0.05, gs * wh, 0.9); fenceSeg(gs * wh, 2.0, gs * wh, depth);
  { const hinge = yardPt(Y, gs * wh, 0.9), out = yardPt(Y, gs * (wh + 0.55), 0.9); B.wood.add(BOXG, GX.mtx((hinge.x + out.x) / 2, y + 0.6, (hinge.z + out.z) / 2, 0, Math.atan2(out.x - hinge.x, out.z - hinge.z), 0, 0.04, 1.05, 1.05), wood, 0.6); }
  /* parrilla de ladrillo contra el fondo */
  const pu = -gs * (wh - 1.05), pq = yardPt(Y, pu, depth - 0.5);
  B.hbrick.add(BOXG, GX.mtx(pq.x, y + 0.5, pq.z, 0, ry, 0, 1.4, 1.0, 0.75), 0xffffff, 0.83);
  B.chrome.add(BOXG, GX.mtx(pq.x, y + 1.02, pq.z, 0, ry, 0, 1.3, 0.04, 0.66), 0x2a2b2d);
  { const ch = yardPt(Y, pu, depth - 0.3); B.hbrick.add(BOXG, GX.mtx(ch.x, y + 1.6, ch.z, 0, ry, 0, 0.5, 1.2, 0.36), 0xffffff, 0.83); B.concrete.add(BOXG, GX.mtx(ch.x, y + 2.24, ch.z, 0, ry, 0, 0.62, 0.08, 0.46), 0xb8b0a4, 0.5); }
  addSolid({ kind: 'box', minX: pq.x - 0.72, maxX: pq.x + 0.72, minZ: pq.z - 0.72, maxZ: pq.z + 0.72, minY: y, maxY: y + 1.05, res: 'stone', hp: 400 }, [proxy(PBOX, pq.x, y + 0.52, pq.z, 1.4, 1.05, 1.4)]);
  { const hq = yardPt(Y, pu + gs * 1.15, depth - 0.45); hideSpots.push({ x: hq.x, y, z: hq.z, kind: 'patio' }); }
  /* pileta de lona o tendedero con ropa */
  if (Math.random() < 0.5) {
    const r = Math.min(1.25, depth / 2 - 0.35), q = yardPt(Y, gs * (wh * 0.3), depth / 2 + 0.1);
    B.plastic.add(new THREE.CylinderGeometry(r, r, 0.72, 28), GX.mtx(q.x, y + 0.36, q.z), pick([0x2f7fd0, 0x3a9a6a, 0x2a6ab8]));
    B.paintFlat.add(new THREE.CylinderGeometry(r - 0.06, r - 0.06, 0.02, 28), GX.mtx(q.x, y + 0.63, q.z), 0x5ec4e8);
    B.plastic.add(new THREE.TorusGeometry(r, 0.06, 6, 28), GX.mtx(q.x, y + 0.72, q.z, Math.PI / 2), 0xf2f2ee);
    addSolid({ kind: 'circle', x: q.x, z: q.z, r: r + 0.05, top: y + 0.74, res: null, hp: Infinity }, [proxy(PCYL, q.x, y + 0.37, q.z, r, 0.74, r)]);
  } else {
    const a = yardPt(Y, gs * 0.2, depth * 0.55), b = yardPt(Y, gs * (wh - 0.6), depth * 0.55), ang = Math.atan2(b.x - a.x, b.z - a.z), L = Math.hypot(b.x - a.x, b.z - a.z);
    for (const q of [a, b]) B.wood.add(BOXG, GX.mtx(q.x, y + 0.9, q.z, 0, 0, 0, 0.07, 1.8, 0.07), 0x6a6a66, 0.6);
    B.chrome.add(BOXG, GX.mtx((a.x + b.x) / 2, y + 1.74, (a.z + b.z) / 2, 0, ang, 0, 0.012, 0.012, L), 0xd8d8d4);
    const CL = [0xe8463c, 0xf2f2ee, 0x2f6fb0, 0xf2c230, 0x3a9a6a, 0xff8ac8];
    for (let i = 0; i < 4; i++) { const t = (i + 0.7) / 4.6, w = rand(0.35, 0.6), hgt = rand(0.45, 0.75); B.paintFlat.add(BOXG, GX.mtx(lerp(a.x, b.x, t), y + 1.73 - hgt / 2, lerp(a.z, b.z, t), 0, ang, 0, 0.015, hgt, w), pick(CL)); }
  }
}
/* huellas de ruedas en los caminos de tierra */
function addPathTracks() {
  for (const sg of PATHS) {
    const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az), dx = (sg.bx - sg.ax) / L, dz = (sg.bz - sg.az) / L, ang = Math.atan2(dx, dz);
    for (let t = 6; t < L - 6; t += 1.5) for (const sd of [-0.85, 0.85]) {
      const x = sg.ax + dx * t + dz * sd, z = sg.az + dz * t - dx * sd, h = terrainH(x, z);
      if (h < 0.5 || foots.some((o) => x > o.minX - 1 && x < o.maxX + 1 && z > o.minZ - 1 && z < o.maxZ + 1)) continue;
      const h1 = terrainH(x - dx * 0.75, z - dz * 0.75), h2 = terrainH(x + dx * 0.75, z + dz * 0.75);
      if (Math.abs(h2 - h1) > 0.35) continue;
      B.paintFlat.add(BOXG, GX.mtx(x, h + 0.012, z, 0, ang, 0, 0.3, 0.05, 1.55), 0x5f4c3a);
    }
  }
}

/* ---------- la ciudad del escondite ---------- */
const CY = 4, SW = 3;
const TOWER_TONES = [0xd8d2c4, 0xc4ccd2, 0xb8a68e, 0xe2dcd0, 0x9aa4ac, 0xc8b49a, 0xd0c0b0, 0xa8b4a0];
const slab = (x0, x1, z0, z1, top, col, bat = B.concrete, solid = true) => {
  bat.add(BOXG, GX.mtx((x0 + x1) / 2, top - 0.3, (z0 + z1) / 2, 0, 0, 0, x1 - x0, 0.6, z1 - z0), col, 0.5);
  if (solid) addSolid({ kind: 'box', minX: x0, maxX: x1, minZ: z0, maxZ: z1, minY: top - 1, maxY: top, res: null, hp: Infinity }, []);
  noGrass.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 });
};
function addFountain(x, z, y, R = 3.2) {
  B.concrete.add(new THREE.CylinderGeometry(R, R + 0.15, 0.7, 40), GX.mtx(x, y + 0.2, z), 0xe8e2d6, 0.5);
  B.glass.add(new THREE.CylinderGeometry(R - 0.25, R - 0.25, 0.05, 40), GX.mtx(x, y + 0.5, z));
  B.concrete.add(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 16), GX.mtx(x, y + 1.1, z), 0xece6da, 0.5);
  B.concrete.add(new THREE.CylinderGeometry(R * 0.4, 0.4, 0.4, 24), GX.mtx(x, y + 2.0, z), 0xece6da, 0.5);
  B.glass.add(new THREE.CylinderGeometry(R * 0.37, R * 0.37, 0.04, 24), GX.mtx(x, y + 2.19, z));
  addSolid({ kind: 'circle', x, z, r: R + 0.1, top: y + 0.55, res: null, hp: Infinity }, [proxy(PCYL, x, y + 0.2, z, R + 0.1, 0.7, R + 0.1)]);
  addSolid({ kind: 'circle', x, z, r: 0.55, top: 999, res: null, hp: Infinity }, [proxy(PCYL, x, y + 1.5, z, 0.5, 3, 0.5)]);
}
function addCrate(x, z, y, s = 1.2, lv = 0) {
  B.wood.add(BOXG, GX.mtx(x, y + s / 2 + lv * s, z, 0, rand(-0.2, 0.2), 0, s, s, s), pick([0xb08a5a, 0xa07a4a, 0xc09a6a]), 0.6);
  addSolid({ kind: 'box', minX: x - s / 2, maxX: x + s / 2, minZ: z - s / 2, maxZ: z + s / 2, minY: y + lv * s, maxY: y + (lv + 1) * s, res: 'wood', hp: 200 }, [proxy(PBOX, x, y + s / 2 + lv * s, z, s, s, s)]);
}
function cityBlockType(i, j) {
  const is = (a, b) => i === a && j === b;
  if (is(4, 4)) return 'mansion';
  if ((i === 1 || i === 2) && (j === 1 || j === 2)) return 'parque';
  if (is(1, 4)) return 'plaza';
  if (i >= 7 && j <= 2) return 'deposito';
  if (i <= 1 && j >= 6) return (i + j) % 2 ? 'deposito' : 'parking';
  if (i === 7 && j >= 3 && j <= 5) return 'tiendas';
  if (i >= 7 && j >= 6) return 'edificio';
  if (i >= 3 && i <= 5 && j >= 3 && j <= 5) return (i + j) % 2 ? 'edificio' : 'tiendas';
  if (is(4, 1) || is(5, 7)) return 'parque';
  if (is(6, 1)) return 'plaza';
  return pick(['casas', 'casas', 'casas', 'casas', 'casas', 'casas', 'tiendas', 'edificio', 'parking', 'parque']);
}
function buildCity() {
  const { N, BS, ST, P, E } = CITY;
  /* calles con veredas, sendas peatonales y líneas */
  for (let k = 0; k <= N; k++) {
    const L = -E + k * P;
    GX.addRoadRect(B, L - ST / 2, L + ST / 2, -E - ST / 2, E + ST / 2, CY + 0.02);
    GX.addRoadRect(B, -E - ST / 2, E + ST / 2, L - ST / 2, L + ST / 2, CY + 0.02);
    noGrass.push({ minX: L - ST / 2, maxX: L + ST / 2, minZ: -E - ST / 2, maxZ: E + ST / 2 }, { minX: -E - ST / 2, maxX: E + ST / 2, minZ: L - ST / 2, maxZ: L + ST / 2 });
  }
  for (let k = 0; k <= N; k++) for (let b = 0; b < N; b++) {
    const L = -E + k * P, a0 = -E + b * P + ST / 2 + 4.6, a1 = -E + (b + 1) * P - ST / 2 - 4.6;
    GX.addLaneMarks(B, L - 0.08, L + 0.08, a0, a1, CY + 0.02, false); GX.addLaneMarks(B, a0, a1, L - 0.08, L + 0.08, CY + 0.02, true);
  }
  for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) {
    const x = -E + a * P, z = -E + b * P;
    if (b > 0) GX.addCrosswalk(B, x, z - ST / 2 - 2.2, CY + 0.02, false, ST - 1);
    if (b < N) GX.addCrosswalk(B, x, z + ST / 2 + 2.2, CY + 0.02, false, ST - 1);
    if (a > 0) GX.addCrosswalk(B, x - ST / 2 - 2.2, z, CY + 0.02, true, ST - 1);
    if (a < N) GX.addCrosswalk(B, x + ST / 2 + 2.2, z, CY + 0.02, true, ST - 1);
  }
  /* manzanas */
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const cx = -E + P / 2 + i * P, cz = -E + P / 2 + j * P, h = BS / 2, top = CY + 0.14;
    const x0 = cx - h, x1 = cx + h, z0 = cz - h, z1 = cz + h;
    /* veredas de baldosas con cordón de hormigón y cuneta */
    const VT = 0xf0ece4;
    slab(x0, x1, z0, z0 + SW, top, VT, B.vereda); slab(x0, x1, z1 - SW, z1, top, VT, B.vereda);
    slab(x0, x0 + SW, z0 + SW, z1 - SW, top, VT, B.vereda); slab(x1 - SW, x1, z0 + SW, z1 - SW, top, VT, B.vereda);
    for (const [ax, az, bx2, bz2] of [[x0, z0, x1, z0 + 0.22], [x0, z1 - 0.22, x1, z1], [x0, z0, x0 + 0.22, z1], [x1 - 0.22, z0, x1, z1]]) B.concrete.add(BOXG, GX.mtx((ax + bx2) / 2, (CY - 0.2 + top + 0.025) / 2, (az + bz2) / 2, 0, 0, 0, bx2 - ax, top + 0.025 - CY + 0.2, bz2 - az), 0xcdc9c1, 0.5);
    for (const [ax, az, bx2, bz2] of [[x0 - 0.38, z0 - 0.38, x1 + 0.38, z0], [x0 - 0.38, z1, x1 + 0.38, z1 + 0.38], [x0 - 0.38, z0, x0, z1], [x1, z0, x1 + 0.38, z1]]) B.paintFlat.add(BOXG, GX.mtx((ax + bx2) / 2, CY + 0.031, (az + bz2) / 2, 0, 0, 0, bx2 - ax, 0.006, bz2 - az), 0x2c2e31);
    if (Math.random() < 0.6) GX.addDrain(B, x0 + rand(3, 7), CY + 0.035, z0 - 0.2, 0);
    if (Math.random() < 0.6) GX.addDrain(B, x1 + 0.2, CY + 0.035, z1 - rand(3, 7), Math.PI / 2);
    /* faroles a mitad de cuadra y árboles en la vereda */
    for (const [sx, sz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if ((i + j + sx + sz + 4) % 2 === 0) { const off = (Math.random() < 0.5 ? -1 : 1) * rand(4, 9); addLamp(cx + (sx ? sx * (h - 0.6) : off), cz + (sz ? sz * (h - 0.6) : off), Math.atan2(sx, sz)); }
    for (const side of [0, 1, 2, 3]) {
      if (Math.random() < 0.45) continue;
      const t = rand(-h + 6, h - 6), x = side < 2 ? cx + t : cx + (side === 2 ? -1 : 1) * (h - 1.5), z = side < 2 ? cz + (side === 0 ? -1 : 1) * (h - 1.5) : cz + t;
      const tr = GX.addTree(B, x, top - 0.1, z, Math.random() < 0.5 ? 0 : 1, rand(0.55, 0.75));
      addSolid({ kind: 'circle', x, z, r: tr.trunkR + 0.08, top: 999, res: 'wood', hp: 300, vis: tr.ranges }, [proxy(PCYL, x, top + tr.height / 2, z, tr.trunkR, tr.height, tr.trunkR), proxy(PSPH, tr.cx, tr.crownY, tr.cz, tr.crownR, tr.crownR * 0.85, tr.crownR)]);
    }
    cityBlock(cityBlockType(i, j), cx, cz, h - SW, top, i, j);
  }
  /* semáforos en las esquinas de adentro, carteles con el nombre de las calles y tapas en el asfalto */
  for (let a = 1; a < N; a++) for (let b = 1; b < N; b++) {
    const x = -E + a * P, z = -E + b * P, litA = Math.random() < 0.5 ? 0 : 2, litB = 2 - litA, o = ST / 2 + 0.55;
    for (const [sx, sz] of [[1, 1], [-1, -1]]) {
      const px = x + sx * o, pz = z + sz * o;
      GX.addTrafficLight(B, px, CY + 0.14, pz, sz > 0 ? Math.PI : 0, litA, litB);
      addSolid({ kind: 'circle', x: px, z: pz, r: 0.14, top: 999, res: null, hp: Infinity }, [proxy(PCYL, px, CY + 2, pz, 0.1, 4, 0.1)]);
    }
  }
  const signs = [], SN = ['Av. Libertad', 'Belgrano', 'Sarmiento', 'Rivadavia', 'Mitre', 'San Martín', 'Moreno', 'Alsina', 'Brown', 'Lavalle', 'Av. del Puerto', 'Corrientes', 'Tucumán', 'Florida', 'Maipú', 'Esmeralda', 'Suipacha', 'Paraná', 'Uruguay', 'Av. Costanera'];
  for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) {
    const x = -E + a * P, z = -E + b * P, px = x - (ST / 2 + 0.55), pz = z + (ST / 2 + 0.55);
    if (a === 0 || b === N) continue;
    B.chrome.add(PCYL, GX.mtx(px, CY + 1.75, pz, 0, 0, 0, 0.05, 3.5, 0.05), 0x3a3d42);
    signs.push({ x: px + 0.62, y: CY + 3.25, z: pz, ry: 0, row: 10 + b }, { x: px, y: CY + 3.52, z: pz - 0.62, ry: Math.PI / 2, row: a });
    addSolid({ kind: 'circle', x: px, z: pz, r: 0.08, top: 999, res: null, hp: Infinity }, []);
  }
  world.add(GX.makeStreetSigns(SN, signs));
  for (let k = 0; k <= N; k++) for (let b = 0; b < N; b++) {
    const L = -E + k * P, mid = -E + b * P + P / 2;
    if (Math.random() < 0.4) GX.addManhole(B, L + pick([-2.6, 2.6]), CY + 0.035, mid + rand(-12, 12));
    if (Math.random() < 0.4) GX.addManhole(B, mid + rand(-12, 12), CY + 0.035, L + pick([-2.6, 2.6]));
  }
  /* autos estacionados junto al cordón y paradas de colectivo */
  for (let k = 0; k <= N; k++) for (let b = 0; b < N; b++) {
    const L = -E + k * P, mid = -E + b * P + P / 2;
    if (Math.random() < 0.55) addCar(L + pick([-1, 1]) * (ST / 2 - 1.3), mid + rand(-9, 9), Math.PI / 2, CY);
    if (Math.random() < 0.55) addCar(mid + rand(-9, 9), L + pick([-1, 1]) * (ST / 2 - 1.3), 0, CY);
    if (Math.random() < 0.12) GX.addBusStop(B, L + ST / 2 + 1.4, CY + 0.14, mid + 4, Math.PI / 2);
  }
  /* costanera con muelles */
  for (const [x, z, a] of [[-E - 40, -60, Math.PI], [-E - 40, 90, Math.PI], [E + 40, 40, 0], [30, E + 40, Math.PI / 2]]) {
    let r0 = 0; const dx = Math.cos(a), dz = Math.sin(a);
    while (r0 < 80 && terrainH(x + dx * r0, z + dz * r0) > 0.4) r0 += 1;
    GX.addDock(B, x + dx * (r0 - 4), 0.9, z + dz * (r0 - 4), a, 22);
  }
  for (let i = 0; i < 160; i++) { const a = rand(0, 6.28), r = rand(CITY.E + 14, CITY.E + 30), x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r * 1.05; if (terrainH(x, z) > 1.2) { if (Math.random() < 0.3) addTree(x, z); else addBushSpot(x, terrainH(x, z) - 0.1, z, rand(0.7, 1.1)); } }
  for (let i = 0; i < 28; i++) { const a = rand(0, 6.28), r = rand(CITY.E + 10, CITY.E + 40); const x = Math.cos(a) * r, z = Math.sin(a) * r; if (terrainH(x, z) > 1.2) addChest(x, z, 'chest', rand(0, 6.28), randTier(0)); }
}
function cityHouse(x, z, w, d, door, top) {
  const R = GX.addHouse(B, x, top - 0.14, z, w, d, rand(4.2, 6.2), door, pick(GX.HOUSE_TONES), { pitched: Math.random() < 0.55, brick: Math.random() < 0.3, walk: true, doorGround: 0.14, garage: Math.random() < 0.5, two: Math.random() < 0.45 });
  addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.foot); yards.push({ foot: R.foot, nx: door.nx, nz: door.nz, y: top - 0.14 });
  noGrass.push({ minX: R.foot.minX - 1.6, maxX: R.foot.maxX + 1.6, minZ: R.foot.minZ - 1.6, maxZ: R.foot.maxZ + 1.6 });
  const sp = R.spots.slice();
  if (Math.random() < 0.45) { const q = takeSpot(sp); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(0.4), q.y); }
  if (Math.random() < 0.4) { const q = takeSpot(sp); if (q) spawnLoot(randLootItem('floor'), q.x, q.z, q.y); }
  for (const q of sp) hideSpots.push({ ...q, kind: 'casa' });
  return R;
}
function cityBlock(type, cx, cz, h, top, i, j) {
  if (type === 'mansion') { buildMansion({ x: cx, z: cz, h: CY }, true); return; }
  if (type === 'casas') {
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = cx + sx * 7.2, lz = cz + sz * 7.2;
      if (Math.random() < 0.12) { addTree(lx, lz); for (let k = 0; k < 6; k++) addBushSpot(lx + rand(-4, 4), CY, lz + rand(-4, 4), rand(0.8, 1.1)); continue; }
      const w = rand(8.6, 10.4), d = rand(8.6, 10.4), alongX = Math.random() < 0.5, nx = alongX ? sx : 0, nz = alongX ? 0 : sz;
      cityHouse(lx + nx * 0.7, lz + nz * 0.7, w, d, { nx, nz }, top);
    }
    for (let t = -h + 1; t <= h - 1; t += 1.5) { if (Math.abs(t) < 2.2) continue; if (Math.random() < 0.75) addBushSpot(cx + t, CY, cz, 0.78); if (Math.random() < 0.75) addBushSpot(cx, CY, cz + t, 0.78); }
    if (Math.random() < 0.5) addChest(cx + rand(-1, 1), cz + rand(-1, 1), 'chest', rand(0, 6.28), randTier(0.3));
    return;
  }
  if (type === 'tiendas') {
    slab(cx - h, cx + h, cz - h, cz + h, top, 0xc8c2b6);
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
      const R = GX.addShop(B, cx + sx * 7, top, cz + sz * 8, 12.4, 10, { nx: 0, nz: sz }, pick(GX.HOUSE_TONES), 0);
      addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.foot);
      const sp = R.spots.slice();
      if (Math.random() < 0.7) { const q = takeSpot(sp); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(0.6), q.y); }
      for (const q of sp) hideSpots.push({ ...q, kind: 'local' });
    }
    for (let k = 0; k < 4; k++) { const x = cx + rand(-h + 2, h - 2), z = cz + rand(-1.6, 1.6); GX.addDumpster(B, x, top, z, rand(-0.2, 0.2)); addSolid({ kind: 'box', minX: x - 0.95, maxX: x + 0.95, minZ: z - 0.55, maxZ: z + 0.55, minY: top, maxY: top + 1.35, res: 'metal', hp: 400 }, [proxy(PBOX, x, top + 0.65, z, 1.9, 1.3, 1.1)]); hideSpots.push({ x: x + 1.6, y: top, z, kind: 'contenedor' }); }
    for (let k = 0; k < 5; k++) addCrate(cx + rand(-h + 2, h - 2), cz + rand(-1.5, 1.5), top, 1.1);
    return;
  }
  if (type === 'edificio') {
    slab(cx - h, cx + h, cz - h, cz + h, top, 0xcfc9bd);
    const tower = (x, z, w, d, hh) => { const R = GX.addTower(B, x, top, z, w, d, hh, pick(TOWER_TONES)); addKitSolids(R.solids); foots.push(R.foot); };
    if (Math.random() < 0.5) { tower(cx - 6.5, cz, 11.5, 22, rand(18, 34)); tower(cx + 7, cz, 10.5, 22, rand(14, 30)); }
    else tower(cx, cz, 20, 20, rand(26, 46));
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + sx * (h - 1.5), z = cz + sz * (h - 1.5); B.concrete.add(BOXG, GX.mtx(x, top + 0.3, z, 0, 0, 0, 2.2, 0.6, 2.2), 0x9a968e, 0.5); addBushSpot(x, top + 0.45, z, 0.95); }
    GX.addBench(B, cx, top, cz + h - 1, 0); GX.addBench(B, cx, top, cz - h + 1, Math.PI);
    return;
  }
  if (type === 'deposito') {
    slab(cx - h, cx + h, cz - h, cz + h, top, 0x9a9892);
    const door = pick([{ nx: 1, nz: 0 }, { nx: -1, nz: 0 }, { nx: 0, nz: 1 }, { nx: 0, nz: -1 }]);
    const R = GX.addWarehouse(B, cx, top, cz, 25, 23, door);
    addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.foot);
    const sp = R.spots.slice();
    for (let k = 0; k < 2; k++) { const q = takeSpot(sp); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(0.8), q.y); }
    for (const q of sp) hideSpots.push({ ...q, kind: 'depósito' });
    return;
  }
  if (type === 'parking') {
    slab(cx - h, cx + h, cz - h, cz + h, top, 0x45474b);
    for (const row of [-7, 0, 7]) for (let k = -2; k <= 2; k++) {
      B.paintFlat.add(BOXG, GX.mtx(cx + k * 4.6 - 2.3, top + 0.01, cz + row, 0, 0, 0, 0.12, 0.01, 4.8), 0xf2f0e8);
      if (Math.random() < 0.7) { addCar(cx + k * 4.6, cz + row, Math.PI / 2, top); hideSpots.push({ x: cx + k * 4.6 + 2.3, y: top, z: cz + row, kind: 'autos' }); }
    }
    return;
  }
  if (type === 'plaza') {
    slab(cx - h, cx + h, cz - h, cz + h, top, 0xd6cdbc);
    for (let a = -h + 2; a < h; a += 4) for (let b = -h + 2; b < h; b += 4) B.paintFlat.add(BOXG, GX.mtx(cx + a, top + 0.005, cz + b, 0, 0, 0, 1.9, 0.01, 1.9), (a + b) % 8 === 0 ? 0xc8bca6 : 0xdcd2c0);
    addFountain(cx, cz, top, 3.6);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + sx * 8, z = cz + sz * 8; B.concrete.add(new THREE.CylinderGeometry(1.4, 1.5, 0.6, 20), GX.mtx(x, top + 0.3, z), 0xb8b0a0, 0.5); addTree(x, z); addBushSpot(x + sx * 1.6, top, z, 0.8); GX.addBench(B, cx + sx * 4.5, top, cz + sz * 9.5, sz > 0 ? 0 : Math.PI); }
    addLamp(cx + 6, cz, 0); addLamp(cx - 6, cz, Math.PI);
    addChest(cx + 5, cz + 5, 'chest', rand(0, 6.28), randTier(1));
    return;
  }
  /* parque */
  B.concrete.add(BOXG, GX.mtx(cx, CY - 0.06, cz, 0, 0, 0, 2.2, 0.2, h * 2), 0xcfc4ad, 0.5); B.concrete.add(BOXG, GX.mtx(cx, CY - 0.06, cz, 0, 0, 0, h * 2, 0.2, 2.2), 0xcfc4ad, 0.5);
  addFountain(cx, cz, CY, 2.4);
  for (let k = 0; k < 7; k++) { const x = cx + pick([-1, 1]) * rand(4, h - 2), z = cz + pick([-1, 1]) * rand(4, h - 2); addTree(x, z); }
  for (let k = 0; k < 5; k++) { const bx2 = cx + pick([-1, 1]) * rand(4, h - 3), bz2 = cz + pick([-1, 1]) * rand(4, h - 3); for (let q = 0; q < 6; q++) addBushSpot(bx2 + rand(-2.2, 2.2), CY, bz2 + rand(-2.2, 2.2), rand(0.85, 1.25)); }
  if (Math.random() < 0.6) GX.addPlayground(B, cx - 8, CY, cz + 8);
  GX.addBench(B, cx + 4, CY, cz - 3, 0); GX.addBench(B, cx - 4, CY, cz + 3, Math.PI);
  if (Math.random() < 0.6) addChest(cx + rand(-h + 3, h - 3), cz + rand(-h + 3, h - 3), 'chest', rand(0, 6.28), randTier(0.6));
}

function buildIslandWorld() {

  const boxes = [];
  const free = (x, z, w, d, m = 2.5) => !boxes.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 + m && Math.abs(b.z - z) < (b.d + d) / 2 + m);
  for (const p of POIS) {
    if (p.mansion) { buildMansion(p); continue; }
    if (p.fort) { buildFortress(p); continue; }
    if (p.farm) { buildFarm(p); continue; }
    if (p.island) { buildIsland(p); continue; }
    if (p.peak || p.n === 'Faro Sur' || p.n === 'Cantera Gris') { const a = rand(0, 6.28); secretSpots.push({ x: p.x + Math.cos(a) * 6.5, z: p.z + Math.sin(a) * 6.5, fixed: false, name: p.n }); }
    if (p.n === 'Cantera Gris') for (let i = 0; i < 22; i++) { const a = rand(0, 6.28), r = rand(8, p.r + 6), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (free(x, z, 3, 3, 1.5)) { boxes.push({ x, z, w: 3, d: 3 }); addRock(x, z); } }
    const n = p.town ? randi(8, 11) : p.peak ? 1 : randi(4, 6);
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 18; tries++) {
        const a = (i / n) * Math.PI * 2 + rand(-0.35, 0.35), r = p.peak ? rand(6, 9) : rand(9, p.r - 4);
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, w = rand(6.5, 10), d = rand(6.5, 10.5);
        if (!free(x, z, w, d, p.town ? 4.2 : 3)) continue;
        boxes.push({ x, z, w, d });
        const H = addHouse(x, z, w, d, rand(3.8, 6.4), p), sp = H.spots.slice();
        if (Math.random() < 0.8) { const q = takeSpot(sp); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(p.peak ? 2 : 0.3), q.y); }
        if (Math.random() < 0.6) { const q = takeSpot(sp); if (q) spawnLoot(randLootItem('floor'), q.x, q.z, q.y); }
        for (const q of sp) hideSpots.push({ ...q, kind: 'casa' });
        break;
      }
    }
    addChest(p.x + rand(-2, 2), p.z + rand(-2, 2), 'chest', rand(0, 6.28), randTier(p.peak ? 3 : 1));
    if (p.peak) addChest(p.x + rand(-4, 4), p.z + rand(-4, 4), 'chest', rand(0, 6.28), 3);
    if (p.town) for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.6; addLamp(p.x + Math.cos(a) * 7, p.z + Math.sin(a) * 7, -a); }
    for (let i = p.town ? randi(3, 4) : randi(1, 2); i > 0; i--) {
      for (let tries = 0; tries < 10; tries++) {
        const a = rand(0, 6.28), r = rand(4, p.r), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (!free(x, z, 4.6, 4.6, 1.5)) continue;
        boxes.push({ x, z, w: 4.6, d: 4.6 }); addCar(x, z); break;
      }
    }
    for (let i = randi(3, 5); i > 0; i--) {
      for (let tries = 0; tries < 10; tries++) {
        const a = rand(0, 6.28), r = rand(2, p.r), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        if (!free(x, z, 1, 1, 1)) continue;
        spawnLoot(randLootItem('floor'), x, z); break;
      }
    }
  }
  PATHS.forEach((sg, i) => { if (sg.main || i % 3 === 0) addPowerLine(sg); });
  PATHS.forEach((sg, i) => { if (i % 2 === 1) addPoplarRow(sg, -1); });
  for (let i = 0; i < 620; i++) { const q = vegPoint(); addTree(q.x, q.z); }
  for (let k = 0; k < 18; k++) {
    const c = vegPoint();
    for (let i = 0; i < 16; i++) { const x = c.x + rand(-22, 22), z = c.z + rand(-22, 22); if (terrainH(x, z) > 1.5 && !nearPOI(x, z, 4) && splatAt(x, z)[1] < 0.35) addTree(x, z); }
  }
  for (let i = 0; i < 330; i++) { const q = landPoint(); addRock(q.x, q.z); }
  for (let i = 0; i < 1150; i++) { const q = vegPoint(); GX.addBush(B, q.x, terrainH(q.x, q.z) - 0.1, q.z, rand(0.6, 1.2)); }
  for (let i = 0; i < 75; i++) { const q = landPoint(); addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(0)); }
  for (let i = 0; i < 105; i++) { const q = landPoint(); spawnLoot(randLootItem('floor'), q.x, q.z); }
}
function vegPoint(maxR) {
  for (let i = 0; i < 30; i++) { const q = landPoint(maxR); const w = splatAt(q.x, q.z); if (w[1] < 0.35 && w[3] < 0.55) return q; }
  return landPoint(maxR);
}
function addTree(x, z) {
  const y = terrainH(x, z), s = rand(0.85, 1.3), kind = Math.random() < 0.5 ? 0 : 1;
  const t = GX.addTree(B, x, y - 0.1, z, kind, s);
  const px = [proxy(PCYL, x, y + t.height / 2, z, t.trunkR, t.height, t.trunkR), proxy(PSPH, t.cx, t.crownY, t.cz, t.crownR, t.crownR * 0.85, t.crownR)];
  addSolid({ kind: 'circle', x, z, r: t.trunkR + 0.08, top: 999, res: 'wood', hp: 300, vis: t.ranges }, px);
}
function addRock(x, z) {
  const y = terrainH(x, z), sx = rand(1.0, 2.2), sy = rand(0.7, 1.5), sz = sx * rand(0.75, 1.2), cy = y + sy * 0.25;
  const vis = GX.addRock(B, x, cy, z, sx, sy, sz, rand(0, 6.28));
  addSolid({ kind: 'circle', x, z, r: Math.max(sx, sz) * 0.88, top: cy + sy * 0.95, res: 'stone', hp: 400, vis }, [proxy(PSPH, x, cy, z, sx * 0.95, sy * 0.95, sz * 0.95)]);
}
function addKitSolids(list) {
  for (const a of list) {
    const s = { kind: 'box', minX: a.minX, maxX: a.maxX, minZ: a.minZ, maxZ: a.maxZ, minY: a.minY, maxY: a.maxY, res: null, hp: Infinity, k: a.k };
    let meshes = [];
    if (a.k !== 'block') {
      const px = proxy(PBOX, (a.minX + a.maxX) / 2, (a.minY + a.maxY) / 2, (a.minZ + a.maxZ) / 2, a.maxX - a.minX, a.maxY - a.minY, a.maxZ - a.minZ);
      meshes = [px];
    }
    addSolid(s, meshes);
    if (a.k === 'wall' || a.k === 'ceil' || a.k === 'floor') meshes.forEach(camAdd);
  }
}
function addHouse(x, z, w, d, h, p) {
  let ymax = -1e9, ymin = 1e9;
  for (const fx of [-0.5, 0, 0.5]) for (const fz of [-0.5, 0, 0.5]) { const t = terrainH(x + fx * w, z + fz * d); ymax = Math.max(ymax, t); ymin = Math.min(ymin, t); }
  const y = ymax;
  const dx = p.x - x, dz = p.z - z; let nx = 0, nz = 0;
  if (Math.abs(dx) > Math.abs(dz)) nx = Math.sign(dx) || 1; else nz = Math.sign(dz) || 1;
  const half = nx ? w / 2 : d / 2;
  const doorGround = terrainH(x + nx * (half + 1.2), z + nz * (half + 1.2)) - y;
  const opt = { pitched: Math.random() < (p.town ? 0.45 : 0.35), brick: Math.random() < 0.3, walk: !!p.town && ymax - ymin < 0.35, doorGround, garage: ymax - ymin < 0.6 && Math.random() < 0.45, two: Math.random() < 0.35 };
  const R = GX.addHouse(B, x, y, z, w, d, Math.max(h, 4.2), { nx, nz }, pick(GX.HOUSE_TONES), opt);
  addKitSolids(R.solids);
  for (const r of R.regions) regAdd(r);
  foots.push(R.foot); yards.push({ foot: R.foot, nx, nz, y });
  if (opt.walk) noGrass.push({ minX: R.foot.minX - 1.6, maxX: R.foot.maxX + 1.6, minZ: R.foot.minZ - 1.6, maxZ: R.foot.maxZ + 1.6 });
  return R;
}
const takeSpot = (arr) => (arr && arr.length ? arr.splice(Math.floor(Math.random() * arr.length), 1)[0] : null);
function buildFortress(p) {
  const y = p.h, H = (lx, lz) => terrainH(p.x + lx, p.z + lz);
  const R = GX.addFortress(B, p.x, y, p.z, 0, H);
  addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.keepFoot);
  for (const [tx, ty, tz, tr] of R.towers) addSolid({ kind: 'circle', x: tx, z: tz, r: tr, top: ty, res: null, hp: Infinity }, [proxy(PCYL, tx, ty / 2, tz, tr, ty + 3, tr)]);
  secretSpots.push({ ...R.secret, fixed: true, name: 'Fortaleza' });
  for (const q of R.spots) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(2), q.y);
  addChest(p.x - 12, p.z + 12, 'chest', rand(0, 6.28), randTier(1.5)); addChest(p.x + 14, p.z + 14, 'chest', rand(0, 6.28), randTier(1));
  for (let i = 0; i < 5; i++) spawnLoot(randLootItem('floor'), p.x + rand(-18, 18), p.z + rand(6, 18));
  for (let i = 0; i < 7; i++) { const a = rand(0, 6.28), r = rand(24, 32); addRock(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); }
}
function buildFarm(p) {
  const by = Math.max(terrainH(p.x, p.z - 4), terrainH(p.x + 6, p.z + 5), terrainH(p.x - 6, p.z - 13));
  const R = GX.addBarn(B, p.x, by, p.z - 4, 0);
  addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.foot);
  const sp = R.spots.slice();
  { const q = takeSpot(sp); if (q) secretSpots.push({ ...q, fixed: false, name: 'Granja Los Álamos' }); }
  { const q = takeSpot(sp); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(1.5), q.y); }
  for (const [sx, sz] of [[16, -14], [22, -6]]) { const x = p.x + sx, z = p.z + sz, y = terrainH(x, z); GX.addSilo(B, x, y, z, 3, 13); addSolid({ kind: 'circle', x, z, r: 3.1, top: y + 12, res: null, hp: Infinity }, [proxy(PCYL, x, y + 6, z, 3, 14, 3)]); }
  addHouse(p.x - 18, p.z + 12, 8, 8.5, 4.6, p); addHouse(p.x + 14, p.z + 16, 7, 7.5, 4.2, p);
  addCar(p.x + 2, p.z + 14); addCar(p.x - 6, p.z + 18);
  /* campo cercado con cultivos y fardos */
  const fx0 = p.x - 78, fx1 = p.x - 36, fz0 = p.z - 30, fz1 = p.z + 24;
  const fence = (ax, az, bx2, bz2) => { const L = Math.hypot(bx2 - ax, bz2 - az), n = Math.round(L / 2.5); for (let i = 0; i <= n; i++) { const x = ax + (bx2 - ax) * i / n, z = az + (bz2 - az) * i / n, y = terrainH(x, z); B.wood.add(BOXG, GX.mtx(x, y + 0.55, z, 0, 0, 0, 0.12, 1.3, 0.12), 0x6a4a30, 0.6); if (i < n) { const x2 = ax + (bx2 - ax) * (i + 1) / n, z2 = az + (bz2 - az) * (i + 1) / n, mx = (x + x2) / 2, mz = (z + z2) / 2, my = terrainH(mx, mz), ang = Math.atan2(x2 - x, z2 - z); for (const hy of [0.45, 0.95]) B.wood.add(BOXG, GX.mtx(mx, my + hy, mz, 0, ang, 0, 0.06, 0.1, 2.5), 0x8a6a44, 0.6); } } };
  fence(fx0, fz0, fx1, fz0); fence(fx0, fz1, fx1, fz1); fence(fx0, fz0, fx0, fz1); fence(fx1, fz0, fx1, p.z - 4); fence(fx1, p.z + 4, fx1, fz1);
  for (let x = fx0 + 3; x < fx1 - 2; x += 3.2) for (let z = fz0 + 3; z < fz1 - 2; z += 1.6) if (terrainH(x, z) > 1.5) GX.addBush(B, x, terrainH(x, z) - 0.15, z, rand(0.45, 0.6));
  for (let i = 0; i < 6; i++) { const x = rand(fx0 + 4, fx1 - 4), z = rand(fz0 + 4, fz1 - 4), y = terrainH(x, z); if (y < 1.5) continue; B.paintFlat.add(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 18), GX.mtx(x, y + 0.75, z, 0, rand(0, 3), Math.PI / 2), 0xd8b85a); addSolid({ kind: 'circle', x, z, r: 0.8, top: y + 1.5, res: 'wood', hp: 200 }, [proxy(PCYL, x, y + 0.75, z, 0.75, 1.5, 0.75)]); }
  addChest(p.x - 2, p.z + 8, 'chest', rand(0, 6.28), randTier(1)); for (let i = 0; i < 4; i++) spawnLoot(randLootItem('floor'), p.x + rand(-20, 20), p.z + rand(-20, 20));
}
function buildIsland(p) {
  const y = p.h, A = GX.addAltar(B, p.x, y, p.z);
  addKitSolids(A.solids);
  secretSpots.push({ x: p.x, y: A.top, z: p.z, fixed: true, name: 'Isla Perdida', rot: 0 });
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, r = 17; addHouse(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 6.6, 6.8, 4.3, p); }
  const toC = Math.atan2(-p.z, -p.x);
  let r0 = 5; while (r0 < 120 && terrainH(p.x + Math.cos(toC) * r0, p.z + Math.sin(toC) * r0) > 0.4) r0 += 1;
  GX.addDock(B, p.x + Math.cos(toC) * (r0 - 5), 0.9, p.z + Math.sin(toC) * (r0 - 5), toC, 26);
  for (let i = 0; i < 26; i += 0.5) { const x = p.x + Math.cos(toC) * (r0 - 5 + i), z = p.z + Math.sin(toC) * (r0 - 5 + i); addSolid({ kind: 'box', minX: x - 0.6, maxX: x + 0.6, minZ: z - 0.6, maxZ: z + 0.6, minY: -2, maxY: 0.94, res: null, hp: Infinity }, []); }
  const opp = toC + Math.PI * 0.8; let r1 = 5; while (r1 < 120 && terrainH(p.x + Math.cos(opp) * r1, p.z + Math.sin(opp) * r1) > 0.6) r1 += 1;
  GX.addWreck(B, p.x + Math.cos(opp) * (r1 - 2), terrainH(p.x + Math.cos(opp) * (r1 - 2), p.z + Math.sin(opp) * (r1 - 2)), p.z + Math.sin(opp) * (r1 - 2), opp + 1.2);
  addChest(p.x + 8, p.z - 6, 'chest', rand(0, 6.28), randTier(2)); addChest(p.x - 9, p.z + 7, 'chest', rand(0, 6.28), randTier(1.5));
  for (let i = 0; i < 4; i++) spawnLoot(randLootItem('floor'), p.x + rand(-14, 14), p.z + rand(-14, 14));
}
function buildMansion(p, compact = false) {
  const cx = p.x, cz = compact ? p.z - 3 : p.z - 6;
  let ymax = -1e9;
  for (const fx of [-0.5, 0, 0.5]) for (const fz of [-0.5, 0, 0.5]) ymax = Math.max(ymax, terrainH(cx + fx * 29, cz + fz * 21));
  const R = GX.addMansion(B, cx, ymax, cz, 0, { basement: !compact });
  addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.foot);
  const T = { lib: 3, liv: 2, din: 2, kit: 1, bed: 2, game: 3, suite: 3, study: 4, hall: 2, hallU: 2, roof: 3 };
  for (const [k, t] of Object.entries(T)) {
    const q = takeSpot(R.spots[k]); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), k === 'study' ? 4 : Math.max(t, randTier(1.5)), q.y);
    const q2 = takeSpot(R.spots[k]); if (q2) spawnLoot(randLootItem('chest', Math.min(4, t + 1)), q2.x, q2.z, q2.y);
    if (Math.random() < 0.6) { const q3 = takeSpot(R.spots[k]); if (q3) spawnLoot(randLootItem('floor'), q3.x, q3.z, q3.y); }
  }
  { const q = takeSpot(R.spots.suite); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), Math.random() < 0.5 ? 4 : 3, q.y); }
  { const q = takeSpot(R.spots.lib); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), 3, q.y); }
  for (const k of Object.keys(R.spots)) for (const q of R.spots[k]) hideSpots.push({ ...q, kind: 'casa' });
  if (compact) {
    /* versión ciudad: jardín chico con setos y faroles */
    const zf = p.z + 14.2;
    for (let xx = p.x - 15.5; xx <= p.x + 15.5; xx += 1.25) if (Math.abs(xx - p.x) > 2.4) addBushSpot(xx, CY, zf, 0.72);
    for (const sx of [-1, 1]) { addLamp(p.x + sx * 2.2, zf - 0.6, sx > 0 ? -Math.PI / 2 : Math.PI / 2); addBushSpot(p.x + sx * 11, CY, p.z + 10, 1.1); addBushSpot(p.x + sx * 13, CY, p.z + 10.6, 0.9); }
    B.concrete.add(BOXG, GX.mtx(p.x, CY - 0.06, (cz + 10.5 + zf) / 2, 0, 0, 0, 3.6, 0.2, zf - cz - 10.5), 0xd6cfc2, 0.5);
    lobby = { x: p.x + 0.7, y: CY + 0.04, z: p.z + 11.4, off: 2.3 };
    return;
  }
  /* jardín */
  const yAt = (x, z) => terrainH(x, z);
  const bx = (bat, x0, x1, y0, y1, z0, z1, col, uv) => bat.add(BOXG, GX.mtx((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, 0, x1 - x0, y1 - y0, z1 - z0), col, uv);
  const X0 = p.x - 33, X1 = p.x + 33, Z0 = cz - 17, Z1 = p.z + 34;
  const wallSeg = (ax, az, bx2, bz2) => {
    const len = Math.hypot(bx2 - ax, bz2 - az), n = Math.max(1, Math.round(len / 3));
    for (let i = 0; i < n; i++) {
      const x0 = ax + (bx2 - ax) * i / n, x1 = ax + (bx2 - ax) * (i + 1) / n, z0 = az + (bz2 - az) * i / n, z1 = az + (bz2 - az) * (i + 1) / n;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, y = yAt(mx, mz), th = 0.45;
      const a = { minX: Math.min(x0, x1) - (x0 === x1 ? th / 2 : 0), maxX: Math.max(x0, x1) + (x0 === x1 ? th / 2 : 0), minZ: Math.min(z0, z1) - (z0 === z1 ? th / 2 : 0), maxZ: Math.max(z0, z1) + (z0 === z1 ? th / 2 : 0) };
      bx(B.concrete, a.minX, a.maxX, y - 1, y + 0.5, a.minZ, a.maxZ, 0xd8d0c0, 0.5);
      bx(B.concrete, a.minX - 0.06, a.maxX + 0.06, y + 0.5, y + 0.6, a.minZ - 0.06, a.maxZ + 0.06, 0xece6da, 0.5);
      addSolid({ kind: 'box', ...a, minY: y - 1, maxY: y + 0.6, res: null, hp: Infinity }, [proxy(PBOX, mx, y, mz, a.maxX - a.minX, 1.2, a.maxZ - a.minZ)]);
    }
  };
  const pillar = (x, z, lampOn) => {
    const y = yAt(x, z);
    bx(B.concrete, x - 0.4, x + 0.4, y - 0.5, y + 1.9, z - 0.4, z + 0.4, 0xece6da, 0.5);
    bx(B.concrete, x - 0.48, x + 0.48, y + 1.9, y + 2.02, z - 0.48, z + 0.48, 0xd8d0c0, 0.5);
    if (lampOn) { B.chrome.add(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 8), GX.mtx(x, y + 2.2, z)); B.paintFlat.add(new THREE.SphereGeometry(0.2, 14, 10), GX.mtx(x, y + 2.5, z), 0xfff1c8); }
    addSolid({ kind: 'circle', x, z, r: 0.45, top: y + 2.02, res: null, hp: Infinity }, [proxy(PBOX, x, y + 0.7, z, 0.8, 2.4, 0.8)]);
  };
  const G = 3.2;
  wallSeg(X0, Z1, p.x - G, Z1); wallSeg(p.x + G, Z1, X1, Z1);
  wallSeg(X0, Z0, p.x - G, Z0); wallSeg(p.x + G, Z0, X1, Z0);
  wallSeg(X0, Z0, X0, p.z - G); wallSeg(X0, p.z + G, X0, Z1);
  wallSeg(X1, Z0, X1, p.z - G); wallSeg(X1, p.z + G, X1, Z1);
  for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1], [p.x - G, Z1], [p.x + G, Z1], [p.x - G, Z0], [p.x + G, Z0], [X0, p.z - G], [X0, p.z + G], [X1, p.z - G], [X1, p.z + G]]) pillar(x, z, true);
  /* camino de entrada, fuente y setos */
  const fz = p.z + 21, yF = yAt(p.x, fz);
  const strip = (x0, x1, z0, z1) => { noGrass.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 }); const y = yAt((x0 + x1) / 2, (z0 + z1) / 2); bx(B.concrete, x0, x1, y - 0.3, y + 0.04, z0, z1, 0xd6cfc2, 0.5); };
  strip(p.x - 1.8, p.x + 1.8, fz + 5.2, Z1 + 0.5); strip(p.x - 1.8, p.x + 1.8, cz + 14.2, fz - 5.2);
  strip(p.x - 5.2, p.x + 5.2, fz - 5.2, fz - 3.6); strip(p.x - 5.2, p.x + 5.2, fz + 3.6, fz + 5.2);
  strip(p.x - 5.2, p.x - 3.6, fz - 3.6, fz + 3.6); strip(p.x + 3.6, p.x + 5.2, fz - 3.6, fz + 3.6);
  B.concrete.add(new THREE.CylinderGeometry(3.2, 3.35, 0.7, 40), GX.mtx(p.x, yF + 0.2, fz), 0xe8e2d6, 0.5);
  B.glass.add(new THREE.CylinderGeometry(2.95, 2.95, 0.05, 40), GX.mtx(p.x, yF + 0.5, fz));
  B.concrete.add(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 16), GX.mtx(p.x, yF + 1.1, fz), 0xece6da, 0.5);
  B.concrete.add(new THREE.CylinderGeometry(1.3, 0.4, 0.4, 24), GX.mtx(p.x, yF + 2.0, fz), 0xece6da, 0.5);
  B.glass.add(new THREE.CylinderGeometry(1.2, 1.2, 0.04, 24), GX.mtx(p.x, yF + 2.19, fz));
  B.concrete.add(new THREE.CylinderGeometry(0.12, 0.2, 0.9, 12), GX.mtx(p.x, yF + 2.6, fz), 0xece6da, 0.5);
  addSolid({ kind: 'circle', x: p.x, z: fz, r: 3.3, top: yF + 0.55, res: null, hp: Infinity }, [proxy(PCYL, p.x, yF + 0.2, fz, 3.3, 0.7, 3.3)]);
  addSolid({ kind: 'circle', x: p.x, z: fz, r: 0.55, top: 999, res: null, hp: Infinity }, [proxy(PCYL, p.x, yF + 1.5, fz, 0.5, 3, 0.5)]);
  for (let zz = fz + 6; zz < Z1 - 1; zz += 1.15) for (const sx of [-1, 1]) GX.addBush(B, p.x + sx * 2.6, yAt(p.x + sx * 2.6, zz), zz, 0.75);
  for (let zz = cz + 15.5; zz < fz - 6; zz += 1.15) for (const sx of [-1, 1]) GX.addBush(B, p.x + sx * 2.6, yAt(p.x + sx * 2.6, zz), zz, 0.7);
  for (let xx = X0 + 2; xx < X1 - 1; xx += 1.3) { if (Math.abs(xx - p.x) < G + 1) continue; GX.addBush(B, xx, yAt(xx, Z1 - 1.3), Z1 - 1.3, 0.9); }
  for (let zz = Z0 + 4; zz < Z1 - 4; zz += 8.5) { if (Math.abs(zz - p.z) < G + 2) continue; addPoplar(X0 + 2.2, zz); addPoplar(X1 - 2.2, zz); }
  for (const zz of [cz + 17, fz + 8, fz + 14]) for (const sx of [-1, 1]) addLamp(p.x + sx * 2.3, zz, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
  addCar(cx - 12, cz + 15); addCar(cx + 12.5, cz + 14);
  for (const [x, z, t] of [[p.x - 20, fz, 2], [p.x + 20, fz + 4, 2], [cx, Z0 + 3, 3]]) addChest(x, z, 'chest', rand(0, 6.28), t);
  for (let i = 0; i < 4; i++) spawnLoot(randLootItem('floor'), p.x + rand(-28, 28), p.z + rand(16, 30));
  mansionGrounds(cx, ymax, cz);
  lobby = { x: p.x + 0.7, y: yAt(p.x + 0.7, fz + 8), z: fz + 8, off: 2.3 };
}
function addPoplar(x, z) {
  const y = terrainH(x, z), t = GX.addTree(B, x, y - 0.1, z, 2, rand(0.85, 1.15));
  addSolid({ kind: 'circle', x, z, r: t.trunkR + 0.06, top: 999, res: 'wood', hp: 300, vis: t.ranges }, [proxy(PCYL, x, y + t.height / 2, z, t.trunkR, t.height, t.trunkR), proxy(PSPH, x, t.crownY, z, t.crownR, t.height * 0.4, t.crownR)]);
}
function nearPOI(x, z, m) { return POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + m); }
function addPowerLine(sg) {
  const len = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az), dx = (sg.bx - sg.ax) / len, dz = (sg.bz - sg.az) / len, nx = -dz, nz = dx, rot = Math.atan2(nx, nz) + Math.PI / 2;
  let prev = null;
  for (let t = 10; t < len - 10; t += 30) {
    const x = sg.ax + dx * t + nx * 5, z = sg.az + dz * t + nz * 5;
    if (nearPOI(x, z, 2) || terrainH(x, z) < 1) { prev = null; continue; }
    const y = terrainH(x, z), tops = GX.addPole(B, x, y, z, rot);
    addSolid({ kind: 'circle', x, z, r: 0.2, top: 999, res: null, hp: Infinity }, [proxy(PCYL, x, y + 4, z, 0.15, 8.2, 0.15)]);
    if (prev) for (let k = 0; k < 3; k++) GX.addWire(B, prev[k], tops[k]);
    prev = tops;
  }
}
function addPoplarRow(sg, side) {
  const len = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az), dx = (sg.bx - sg.ax) / len, dz = (sg.bz - sg.az) / len, nx = -dz, nz = dx;
  for (let t = 8; t < len - 8; t += rand(6.5, 8.5)) {
    const x = sg.ax + dx * t + nx * 6.5 * side, z = sg.az + dz * t + nz * 6.5 * side;
    if (nearPOI(x, z, 3) || terrainH(x, z) < 1.2 || Math.random() < 0.08) continue;
    addPoplar(x, z);
  }
}
function addLamp(x, z, rot) {
  const y = terrainH(x, z); GX.addLamp(B, x, y, z, rot);
  addSolid({ kind: 'circle', x, z, r: 0.15, top: 999, res: null, hp: Infinity }, [proxy(PCYL, x, y + 3, z, 0.1, 6, 0.1)]);
}
function addCar(x, z, rot, yIn) {
  const y = yIn ?? terrainH(x, z), turn = rot !== undefined ? Math.abs(Math.sin(rot)) > 0.5 : Math.random() < 0.5;
  const vis = GX.addCar(B, x, y, z, (turn ? Math.PI / 2 : 0) + (Math.random() < 0.5 ? Math.PI : 0), pick(CAR_COLS));
  const hx = turn ? 0.95 : 2.25, hz = turn ? 2.25 : 0.95;
  addSolid({ kind: 'box', minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, minY: y - 0.5, maxY: y + 1.5, res: 'metal', hp: 450, vis }, [proxy(PBOX, x, y + 0.8, z, hx * 2, 1.4, hz * 2)]);
}
function addChest(x, z, kind = 'chest', rot = rand(0, Math.PI * 2), tier = 0, yIn) {
  if (kind === 'supply') tier = 3;
  const y = yIn ?? terrainH(x, z), cg = GX.chestGeos(kind === 'supply' ? 0 : tier), M = kind === 'supply' ? GX.M.supply : GX.M.chests[tier];
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
  const base = new THREE.Mesh(cg.base, M); base.castShadow = base.receiveShadow = true;
  const pivot = new THREE.Group(); pivot.position.set(0, 0.52, -0.31);
  const lid = new THREE.Mesh(cg.lid, M); lid.castShadow = true; pivot.add(lid);
  const glow = glowSprite(kind === 'supply' ? 0x58b4ff : CHEST_T[tier].glow, 2.2 + tier * 0.35, 0.36 + tier * 0.06); glow.position.y = 0.55;
  g.add(base, pivot, glow);
  if (tier >= 5) { const pil = new THREE.Mesh(PILLAR, tier === 6 ? PILLAR_MQ : PILLAR_MS); pil.scale.set(1, tier === 6 ? 160 : 75, 1); pil.renderOrder = 2; g.add(pil); const halo = new THREE.Group(); for (let i = 0; i < (tier === 6 ? 3 : 2); i++) { const r = new THREE.Mesh(HALO, tier === 6 ? glowMat(SHELL_COLS[i * 2]) : glowMat(0xff2b4e)); r.rotation.set(rand(0, 3), rand(0, 3), 0); r.scale.setScalar(1.1 + i * 0.25); halo.add(r); } halo.position.y = 0.6; g.add(halo); g.userData.pillar = pil; g.userData.halo = halo; }
  else if (kind !== 'supply' && tier >= 2) { const beam = new THREE.Mesh(BEAM, beamMats[Math.min(RAR.length - 1, tier + 1)]); beam.position.y = 3; if (yIn !== undefined) { beam.scale.y = 0.45; beam.position.y = 1.35; } g.add(beam); glow.userData.beam = beam; }
  let balloon = null;
  if (kind === 'supply') {
    balloon = new THREE.Group();
    const dome = new THREE.Mesh(CHUTE, GX.M.fabricBalloon); dome.position.y = 4.4; dome.castShadow = true; balloon.add(dome);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const a = V3(sx * 0.42, 0.55, sz * 0.28), b = V3(sx * 1.75, 4.6, sz * 1.75), dv = b.clone().sub(a), len = dv.length();
      const l = new THREE.Mesh(PCYL, GX.M.chrome); l.scale.set(0.012, len, 0.012); l.position.copy(a).addScaledVector(dv, 0.5); l.quaternion.setFromUnitVectors(UP, dv.normalize()); balloon.add(l);
    }
    g.add(balloon); g.position.y = y + 90;
  }
  world.add(g);
  const ch = { g, pivot, glow, x, z, y, rot, kind, tier, open: false, openT: 0, falling: kind === 'supply', balloon, indoor: yIn !== undefined, region: yIn !== undefined ? regionAt(x, y + 0.1, z) : null };
  chests.push(ch); return ch;
}
function spawnLoot(item, x, z, y) {
  if (y === undefined) y = groundHeight(x, z, 999);
  else y = groundHeight(x, z, y + 0.5);
  const g = new THREE.Group(); g.position.set(x, y, z);
  const ring = new THREE.Mesh(RING, ringMats[item.rar]); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  const model = new THREE.Group(); model.position.y = 0.7; g.add(model);
  const mm = new THREE.Mesh(GX.itemGeo(item), GX.M.weapon); mm.castShadow = true; mm.scale.setScalar(2.3); model.add(mm);
  const gl = glowSprite(RAR[item.rar].h, item.rar >= 3 ? 2.2 : 1.4, 0.32); gl.position.y = 0.7; g.add(gl);
  if (item.rar >= 3) { const beam = new THREE.Mesh(BEAM, beamMats[item.rar]); beam.position.y = 3; if (regionAt(x, y + 0.1, z)) { beam.scale.y = 0.45; beam.position.y = 1.35; } g.add(beam); }
  world.add(g);
  const L = { item, g, model, x, z, y, alive: true, ph: rand(0, 6), region: regionAt(x, y + 0.1, z) };
  loot.push(L); return L;
}
function removeLoot(L) { L.alive = false; if (L.g.parent) L.g.parent.remove(L.g); }
function landPoint(maxR, avoid = true) {
  for (let i = 0; i < 60; i++) {
    const x = rand(-WORLD / 2 + 20, WORLD / 2 - 20), z = rand(-WORLD / 2 + 20, WORLD / 2 - 20);
    if (terrainH(x, z) < 1.5) continue;
    if (avoid && (POIS.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 5) || PATHS.some((sg) => segDist(x, z, sg) < 4))) continue;
    return { x, z };
  }
  return { x: 0, z: 0 };
}

/* ---------- personajes ---------- */
function textSprite(txt, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const x = cv.getContext('2d'); x.font = '900 38px Nunito, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = 'rgba(0,40,40,.85)'; x.strokeText(txt, 128, 32); x.fillStyle = color; x.fillText(txt, 128, 32);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(2.0, 0.5, 1); s.renderOrder = 10; return s;
}

/* ---------- personajes ---------- */
let uid = 0;
function rainbowize(H) {
  let k = 0;
  H.model.traverse((o) => { if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.userData.ph = (k++ % 3) * 0.33; RAINBOW_MATS.push(o.material); } });
}
function makeChar(o) {
  const c = {
    id: uid++, name: o.name, isPlayer: !!o.isPlayer, isClone: !!o.isClone, decoy: !!o.decoy, owner: o.owner || null,
    pos: V3(), vel: V3(), yaw: 0, luz: MAX_LUZ, alive: true, out: false, state: 'blimp', onGround: false, inWater: false,
    inv: [null, null, null, null, null], sel: -1, mats: { wood: 0, stone: 0, metal: 0 }, buildMat: 0,
    swingT: 0, swingDur: 0.4, stormAcc: 0, phase: 0, stepT: 0, kb: V3(), grap: null,
    tags: 0, score: 0, coins: 0, deathT: 0, pers: o.pers || null, ai: null, wantJump: false, life: 0,
    role: 'hider', ring: 0, finishT: 0, place: 0, foundT: 0,
    turboT: 0, capaT: 0, escT: 0, radarT: 0, protT: 0, tagCd: 0, frozenT: 0, fly: null, flyUp: false, glideAuto: false, disg: null, stillT: 0, useCd: 0,
    avatar: o.avatar || null, label: null, bub: null,
  };
  const pal = o.pal || (o.avatar ? o.avatar.pal : SHOP.randomAvatar().pal);
  c.pal = pal;
  c.h = GX.makeHumanoid(pal, c.isClone && !c.decoy);
  if (pal.rainbow && !(c.isClone && !c.decoy)) rainbowize(c.h);
  if (c.isClone && !c.decoy) { const s = textSprite('TU ECO', '#7ffcf0'); s.position.y = 2.25; c.h.root.add(s); }
  world.add(c.h.root);
  everyone.push(c);
  return c;
}
function setRole(c, role) {
  c.role = role;
  if (c.label) { c.h.root.remove(c.label); c.label = null; }
  if (role === 'seeker') { c.label = textSprite('BUSCA', '#ff7a6a'); c.label.position.y = 2.3; c.label.scale.set(1.6, 0.4, 1); c.h.root.add(c.label); }
}
const held = (c) => (c.sel >= 0 ? c.inv[c.sel] : null);
const friendly = (a, b) => a === b || (a.isClone && a.owner === b) || (b.isClone && b.owner === a) || (a.isClone && b.isClone && a.owner === b.owner);
const dist2 = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
const real = (c) => !c.isClone && !c.decoy;
const aliveCount = () => everyone.reduce((n, c) => n + (c.alive && real(c) ? 1 : 0), 0);
const dispName = (c) => (c.isPlayer ? 'Vos' : c.isClone && !c.decoy ? 'Tu Eco' : c.name);
const itemName = (it) => (!it ? '' : it.kind === 'g' ? GADGETS[it.type].n : 'Herramienta');

function selectSlot(c, i) {
  if (c.sel === i) return;
  c.sel = i;
  if (c.isPlayer) renderSlots();
}
function giveItem(c, item) {
  for (const it of c.inv) if (it && it.kind === 'g' && it.type === item.type && !it.active) { it.uses += item.uses; return null; }
  const i = c.inv.indexOf(null);
  if (i >= 0) { c.inv[i] = item; return null; }
  return item;
}


/* ---------- efectos ---------- */
function impact(p, kind) {
  if (kind === 'char') GX.fx.sparks(p, 7, 0xff5a40, 3, 0.07, 6, 0.25);
  else if (kind === 'shield') GX.fx.sparks(p, 9, 0x58b4ff, 4, 0.09, 4, 0.3);
  else if (kind === 'metal') GX.fx.sparks(p, 12, 0xffa040, 6, 0.06, 9, 0.35);
  else if (kind === 'wood') { GX.fx.sparks(p, 4, 0xd09a60, 3, 0.05, 9, 0.45); GX.fx.puff(p, 0xbfa684, 0.6, 0.5, 0.3, 0.45); }
  else if (kind === 'stone') { GX.fx.sparks(p, 5, 0xffe0a0, 4, 0.05, 9, 0.3); GX.fx.puff(p, 0xb5b0a6, 0.7, 0.6, 0.3, 0.5); }
  else { GX.fx.puff(p, 0xa8977a, 0.8, 0.7, 0.35, 0.55); GX.fx.sparks(p, 3, 0xffd080, 3, 0.05, 9, 0.3); }
}
const surfaceKind = (s) => (!s ? 'ground' : s.piece ? ['wood', 'stone', 'metal'][s.mi] : s.res === 'metal' ? 'metal' : s.res === 'wood' ? 'wood' : 'stone');

/* ---------- audio ---------- */
let AC = null, master = null, noiseBuf = null;
function initAudio() {
  if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.45; master.connect(AC.destination);
    setTimeout(startAmbient, 0);
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 4, AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function sNoise(vol, dur, freq) {
  if (!AC || vol < 0.01) return;
  const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
function sTone(freq, dur, vol, type = 'square', to = null, delay = 0) {
  if (!AC) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
let amb = null;
function startAmbient() {
  if (!AC || amb) return;
  const mk = (type, freq, q) => { const src = AC.createBufferSource(); src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.37; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = AC.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(master); src.start(); return { f, g }; };
  amb = { surf: mk('lowpass', 380, 0.6), wind: mk('bandpass', 650, 0.5), birdT: 4 };
}
function updateAmbient(dt) {
  if (!amb) return;
  const t = AC.currentTime, on = state === 'playing' && !paused && player;
  const r = player ? Math.hypot(player.pos.x, player.pos.z) : 0, coast = clamp(1 - (ISLAND_R - 25 - r) / 140, 0.06, 1);
  amb.surf.g.gain.setTargetAtTime(on ? (0.16 + 0.1 * Math.sin(time * 0.55)) * coast : 0, t, 0.4);
  amb.surf.f.frequency.setTargetAtTime(300 + 160 * Math.max(0, Math.sin(time * 0.55)), t, 0.4);
  const air = player && player.state !== 'ground' ? 0.22 : 0, alt = player ? clamp((player.pos.y - 8) / 40, 0, 1) * 0.05 : 0;
  amb.wind.g.gain.setTargetAtTime(on ? 0.04 + 0.025 * Math.sin(time * 0.21) + alt + air : 0, t, 0.6);
  amb.wind.f.frequency.setTargetAtTime(520 + 260 * Math.sin(time * 0.13) + (air ? 300 : 0), t, 1);
  amb.birdT -= dt;
  if (amb.birdT <= 0) { amb.birdT = rand(5, 13); if (on && player.state === 'ground' && coast < 0.5) { const b = rand(2300, 3600), n = randi(2, 5); for (let i = 0; i < n; i++) sTone(b * rand(0.92, 1.12), 0.07, 0.02, 'sine', b * rand(1.2, 1.5), i * 0.13); } }
}
const volAt = (p) => (player ? clamp(1 - Math.hypot(p.x - player.pos.x, p.z - player.pos.z) / 130, 0, 1) : 0);
function sfxBoom(p, kind) {
  const v = clamp(1 - Math.hypot(p.x - (player ? player.pos.x : 0), p.z - (player ? player.pos.z : 0)) / 260, 0, 1);
  if (v <= 0.01) return;
  if (kind === 'wave') { sTone(180, 0.5, 0.18 * v, 'sine', 40); sNoise(0.3 * v, 0.4, 600); return; }
  sNoise((kind === 'small' ? 0.5 : 0.85) * v, kind === 'small' ? 0.5 : 1.1, 420); sTone(70, 0.6, 0.22 * v, 'sine', 30);
}
const sfxChest = (tier = 0) => { const k = 1 + tier * 0.125; [523, 659, 784, 1046, ...(tier >= 2 ? [1318] : []), ...(tier >= 3 ? [1568] : []), ...(tier >= 4 ? [2093, 2637] : [])].forEach((f, i) => sTone(f * k, 0.2, 0.08, 'triangle', null, i * 0.06)); };
const sfxPick = () => sTone(660, 0.08, 0.08, 'triangle', 990);
const sfxSecret = () => { [220, 277, 330, 440, 554, 659].forEach((f, i) => sTone(f, 0.5, 0.07, 'sawtooth', f * 1.01, i * 0.09)); sNoise(0.4, 0.8, 500); };
const sfxMythic = () => { const ch = [523, 659, 784, 988, 1175, 1319, 1568, 2093]; ch.forEach((f, i) => { sTone(f, 1.4, 0.06, 'triangle', f * 1.005, i * 0.07); sTone(f / 2, 1.8, 0.04, 'sine', null, i * 0.07); }); sTone(65, 1.6, 0.25, 'sine', 32); sNoise(0.5, 1.6, 900); };
const sfxRumble = () => { sNoise(0.35, 3.2, 180); sTone(48, 3, 0.18, 'sine', 30); };
const sfxBuild = () => sNoise(0.25, 0.1, 700);
const sfxEco = () => { [392, 523, 784, 1046].forEach((f, i) => sTone(f, 0.3, 0.07, 'sine', f * 1.5, i * 0.07)); };
const sfxCoin = (big) => { sTone(big ? 1046 : 1318, 0.07, 0.06, 'square', null); sTone(big ? 1568 : 1760, 0.12, 0.05, 'square', null, 0.06); };
const sfxOrb = () => sTone(880, 0.18, 0.06, 'sine', 1760);
const sfxTag = (p) => { const v = volAt(p); if (v < 0.02) return; sTone(1200, 0.08, 0.1 * v, 'triangle', 600); sNoise(0.12 * v, 0.08, 3000); };
function sfxWhistle(p) { const v = volAt(p); if (v < 0.02) return; sTone(1700, 0.16, 0.09 * v, 'sine', 2500); sTone(2500, 0.22, 0.09 * v, 'sine', 1600, 0.22); }
const sfxRing = () => [784, 1046, 1318].forEach((f, i) => sTone(f, 0.14, 0.07, 'triangle', null, i * 0.05));
const sfxOut = () => { sTone(660, 0.5, 0.08, 'sine', 160); sNoise(0.15, 0.6, 1200); };
function sfxGadget(type, p) {
  const v = volAt(p); if (v < 0.03) return;
  if (type === 'impulso') { sTone(180, 0.35, 0.14 * v, 'sine', 900); return; }
  if (type === 'garfio') { sNoise(0.2 * v, 0.12, 2400); sTone(500, 0.1, 0.05 * v, 'square', 200); return; }
  if (type === 'turbo') { sTone(300, 0.4, 0.08 * v, 'sawtooth', 1200); return; }
  if (type === 'jetpack' || type === 'alas') { sNoise(0.3 * v, 0.6, 900); return; }
  if (type === 'capa' || type === 'disfraz') { [1200, 900, 600].forEach((f, i) => sTone(f, 0.12, 0.05 * v, 'sine', f * 0.6, i * 0.05)); return; }
  sTone(700, 0.2, 0.07 * v, 'triangle', 1400);
}

/* ---------- rayos ---------- */
const HITBOX = [[0.5, 0.33, false], [1.2, 0.35, false], [1.71, 0.19, true]];
function raySphere(o, d, cx, cy, cz, r) {
  const ox = o.x - cx, oy = o.y - cy, oz = o.z - cz;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r, disc = b * b - cc;
  if (disc < 0) return -1;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : -b + Math.sqrt(disc) >= 0 ? 0 : -1;
}
const effT = (x, z, y) => { const th = terrainH(x, z); return underground(x, z, y, th) ? -80 : th; };
function terrainHit(o, d, maxT) {
  if (o.y > 40 && d.y >= 0) return Infinity;
  let prev = 0;
  for (let t = 1.5; ; t += 1.5) {
    const tt = Math.min(t, maxT);
    if (o.y + d.y * tt < effT(o.x + d.x * tt, o.z + d.z * tt, o.y + d.y * tt)) {
      let a = prev, b = tt;
      for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m < effT(o.x + d.x * m, o.z + d.z * m, o.y + d.y * m)) b = m; else a = m; }
      return b;
    }
    prev = tt; if (tt >= maxT) return Infinity;
  }
}
function castRay(o, d, range, shooter, withChars = true) {
  let best = null, bt = range;
  if (withChars) {
    for (const c of everyone) {
      if (!c.alive || c.state === 'blimp' || (shooter && friendly(shooter, c))) continue;
      const tc = (c.pos.x - o.x) * d.x + (c.pos.y + 1.1 - o.y) * d.y + (c.pos.z - o.z) * d.z;
      if (tc < -1.5 || tc > bt + 1.5) continue;
      for (const [oy, r, head] of HITBOX) {
        const t = raySphere(o, d, c.pos.x, c.pos.y + oy, c.pos.z, r);
        if (t >= 0 && t < bt) { bt = t; best = { t, char: c, head }; }
      }
    }
  }
  ray.set(o, d); ray.near = 0; ray.far = bt;
  const hits = ray.intersectObjects(rayList(o, d, Math.min(bt, 2000)), false);
  if (hits.length && hits[0].distance < bt) { const h0 = hits[0]; bt = h0.distance; best = { t: bt, solid: h0.object.userData.solid, normal: h0.face ? h0.face.normal.clone().transformDirection(h0.object.matrixWorld) : null }; }
  const tt = terrainHit(o, d, bt);
  if (tt < bt) { bt = tt; best = { t: tt, terrain: true }; }
  if (best) best.point = o.clone().addScaledVector(d, best.t);
  return best;
}
function los(a, b) {
  tmpA.set(a.pos.x, a.pos.y + 1.6, a.pos.z);
  tmpB.set(b.pos.x - tmpA.x, b.pos.y + 1.3 - tmpA.y, b.pos.z - tmpA.z);
  const len = tmpB.length(); if (len < 0.01) return true;
  tmpB.divideScalar(len);
  ray.set(tmpA, tmpB); ray.near = 0; ray.far = Math.max(0.1, len - 0.6);
  if (ray.intersectObjects(rayList(tmpA, tmpB, ray.far), false).length) return false;
  return terrainHit(tmpA, tmpB, len - 0.6) === Infinity;
}
function hitSolid(s, dmg) {
  if (!s.alive || !s.piece) return;
  s.hp -= dmg;
  const k = Math.round(clamp(s.hp / s.maxHp, 0, 1) * 5) / 5;
  for (const m of s.meshes) m.material = GX.buildMat(s.mi, k);
  if (s.hp <= 0) {
    const c = s.kind === 'box' ? V3((s.minX + s.maxX) / 2, s.baseY + 2, (s.minZ + s.maxZ) / 2) : V3(s.cx * G + G / 2, s.baseY + 2, s.cz * G + G / 2);
    GX.fx.puff(c, 0xb8a890, 3.5, 1.3, 0.6, 0.6); GX.fx.sparks(c, 14, [0xc89058, 0xc8c8c0, 0xb8c4d0][s.mi], 6, 0.09, 9, 0.7); removeSolid(s);
  }
}

/* ---------- empujones inofensivos (ondas de los cofres míticos) ---------- */
function knock(t, dir, power, up = 0) {
  if (t.escT > 0 || t.state === 'blimp') return;
  t.kb.addScaledVector(dir, power);
  if (up) { t.vel.y = Math.max(t.vel.y, up); t.onGround = false; }
}
function ecoGain(n) { const before = ecoE; ecoE = Math.min(100, ecoE + n); if (before < 100 && ecoE >= 100 && player && player.alive) banner('Ranura Eco lista · pulsá G', 2.2, 'eco'); }

/* ---------- objetos (gadgets) ---------- */
function useGadget(c, slot) {
  const it = c.inv[slot];
  if (!it || it.kind !== 'g' || c.useCd > 0 || c.state === 'blimp') return false;
  const G0 = GADGETS[it.type];
  switch (it.type) {
    case 'turbo': c.turboT = G0.dur; break;
    case 'impulso':
      if (c.state !== 'ground' || c.fly) return false;
      c.vel.y = 21; c.onGround = false; c.glideAuto = true;
      GX.fx.ring(V3(c.pos.x, c.pos.y + 0.1, c.pos.z), 3, 0x6ff7ff, 0.5, true); GX.fx.puff(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 0xd8e8f0, 2, 0.8, 0.3, 0.4);
      break;
    case 'garfio': {
      const { o, d } = c.isPlayer ? aimRay() : botAim(c);
      const hit = castRay(o, d, 75, c, false);
      const mz = V3(c.pos.x + Math.sin(c.yaw) * 0.4, c.pos.y + 1.4, c.pos.z + Math.cos(c.yaw) * 0.4);
      if (!hit || !hit.point) { GX.fx.beam(mz, o.clone().addScaledVector(d, 30), 0xd8dde2, 0.015, 0.15); return false; }
      c.grap = { p: hit.point.clone(), t: 0 }; c.fly = null;
      if (c.onGround) { c.vel.y = 5; c.onGround = false; }
      break;
    }
    case 'radar': c.radarT = G0.dur; if (c.isPlayer) GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 60, 0x37e08b, 1.4, true); break;
    case 'senuelo': spawnDecoy(c, 11); break;
    case 'capa': c.capaT = G0.dur; GX.setHolo(c.h, true); break;
    case 'disfraz':
      if (c.disg) { endDisguise(c); it.uses = 0; c.inv[slot] = null; if (c.sel === slot) c.sel = -1; if (c.isPlayer) renderSlots(); return true; }
      if (c.state !== 'ground') return false;
      c.disg = pick(GX.PROP_KINDS); it.active = true; GX.setProp(c.h, c.disg);
      GX.fx.puff(V3(c.pos.x, c.pos.y + 0.8, c.pos.z), 0xe8e0d0, 2, 1, 0.3, 0.5);
      if (c.isPlayer) { banner('Sos un objeto · quedate quieto', 2, '', 'Clic de nuevo para volver a ser vos'); renderSlots(); }
      c.useCd = 0.4; sfxGadget('disfraz', c.pos);
      return true;
    case 'escudo': c.escT = G0.dur; break;
    case 'jetpack': case 'alas':
      c.fly = { kind: it.type, t: G0.dur, dur: G0.dur }; c.grap = null; c.state = 'ground'; c.h.glider.visible = false;
      if (c.onGround) { c.vel.y = 6; c.onGround = false; }
      break;
  }
  it.uses--;
  if (it.uses <= 0) { c.inv[slot] = null; if (c.sel === slot) c.sel = -1; }
  c.useCd = 0.35;
  sfxGadget(it.type, c.pos);
  if (c.isPlayer) { renderSlots(); stats.gadgets++; ecoGain(4); }
  return true;
}
function endDisguise(c) {
  if (!c.disg) return;
  c.disg = null; GX.setProp(c.h, null);
  for (const it of c.inv) if (it && it.type === 'disfraz' && it.active) it.active = false;
  c.inv = c.inv.map((it) => (it && it.type === 'disfraz' && it.uses <= 0 ? null : it));
  GX.fx.puff(V3(c.pos.x, c.pos.y + 0.8, c.pos.z), 0xe8e0d0, 2, 1, 0.3, 0.5);
}
function spawnDecoy(owner, life) {
  const d = makeChar({ name: owner.name, isClone: true, decoy: true, owner, pal: owner.pal });
  d.state = 'ground'; d.onGround = true; d.life = life; d.alive = true;
  d.pos.set(owner.pos.x + Math.sin(owner.yaw) * 1.2, owner.pos.y + 0.1, owner.pos.z + Math.cos(owner.yaw) * 1.2);
  d.yaw = owner.yaw + rand(-0.6, 0.6); d.role = owner.role;
  d.ai = newAI(PERS.equilibrado); d.ai.job = 'decoy';
  decoys.push(d);
  GX.fx.sparks(d.pos.clone().add(V3(0, 1, 0)), 20, 0x46f2e2, 3, 0.08, 1, 0.5);
  return d;
}
function popDecoy(d, by) {
  if (!d.alive) return;
  d.alive = false; d.deathT = time;
  GX.fx.sparks(d.pos.clone().add(V3(0, 1, 0)), 40, 0x46f2e2, 5, 0.1, 2, 0.8); GX.fx.puff(d.pos.clone().add(V3(0, 1, 0)), 0xbff8f4, 2, 1, 0.3, 0.5);
  if (by && by.isPlayer) banner('¡Era un señuelo!', 1.6);
  if (by && by.ai) { by.ai.target = null; by.ai.fooled = time; }
}

/* ---------- atrapar (sin violencia: solo un toque) ---------- */
function canTag(a, t) {
  if (!t.alive || t === a || t.state === 'blimp' || t.escT > 0 || t.protT > 0) return false;
  if (t.isClone && !t.decoy) return false;
  if (mode === 'br') return !friendly(a, t) && !(a.isClone && !a.decoy) && a.luz > 0;
  if (mode === 'esc') return a.role === 'seeker' && t.role === 'hider' && (!hs || hs.phase === 'seek');
  return false;
}
function tagTarget(c) {
  if (!MODES[mode].tag) return null;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let best = null, bd = TAG_R;
  for (const t of everyone) {
    if (!canTag(c, t)) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(t.pos.y - c.pos.y) > 2) continue;
    if (d > 1.1 && (dx * fx + dz * fz) / d < 0.25) continue;
    bd = d; best = t;
  }
  return best;
}
function tryTag(c) {
  if (c.tagCd > 0 || c.frozenT > 0) return false;
  const t = tagTarget(c);
  c.swingT = c.swingDur = 0.32;
  c.tagCd = 0.55;
  if (!t) return false;
  doTag(c, t); return true;
}
function doTag(c, t) {
  if (t.decoy) { popDecoy(t, c); return; }
  const by = c.isClone && c.owner ? c.owner : c;
  const p = V3(t.pos.x, t.pos.y + 1.2, t.pos.z);
  sfxTag(p);
  if (mode === 'br') {
    const s = Math.min(25, t.luz);
    t.luz -= s; by.luz = Math.min(LUZ_CAP, by.luz + s);
    GX.fx.sparks(p, 22, 0xffe28a, 5, 0.1, 1, 0.6); GX.fx.beam(p, V3(c.pos.x, c.pos.y + 1.2, c.pos.z), 0xffe28a, 0.05, 0.25);
    t.protT = 3; t.turboT = Math.max(t.turboT, 2.2); c.tagCd = 1.1; by.tags++;
    if (t.ai) { t.ai.flee = { from: c, until: time + 4 }; }
    if (by.isPlayer) { stats.tags++; ecoGain(10); dmgNumber(V3(t.pos.x, t.pos.y + 2.3, t.pos.z), `+${Math.round(s)} luz`, 'h'); }
    if (t.isPlayer) { hurtFlash = Math.min(1, hurtFlash + 0.5); feed(`${esc(dispName(by))} te robó ${Math.round(s)} de luz`, true, true); }
    if (t.luz <= 0) knockOut(t, by, 'tag');
  } else if (mode === 'esc') {
    endDisguise(t); if (t.capaT > 0) { t.capaT = 0; GX.setHolo(t.h, false); }
    setRole(t, 'seeker'); t.frozenT = 2.5; t.foundT = time; by.tags++; by.score++;
    GX.fx.sparks(p, 30, 0xff7a6a, 5, 0.1, 1, 0.7); GX.fx.ring(V3(t.pos.x, t.pos.y + 0.1, t.pos.z), 3.5, 0xff7a6a, 0.6, true);
    if (t.ai) { t.ai = newAI(t.pers || PERS.equilibrado); }
    feed(`${esc(dispName(by))} encontró a ${esc(dispName(t))}`, by.isPlayer || t.isPlayer, true);
    if (Math.random() < 0.35) botEmote(by, ['festejo', 'aplauso', 'saludo']);
    if (by.isPlayer) { stats.tags++; ecoGain(25); banner('¡Lo encontraste!', 1.6, '', `${esc(t.name)} ahora busca con vos`); }
    if (t.isPlayer) { banner('¡Te encontraron!', 3, 'rsb', 'Ahora buscás vos: atrapá a los que quedan'); hs.playerFound = time; }
    const left = everyone.filter((q) => q.alive && real(q) && q.role === 'hider').length;
    if ([10, 5, 3, 2, 1].includes(left) && !aliveAnnounced[left]) { aliveAnnounced[left] = true; if (player.role === 'seeker' || left <= 3) banner(left === 1 ? '¡Queda 1 escondido!' : `Quedan ${left} escondidos`, 2); }
  }
}
/* silbar en el escondite: da monedas, pero los buscadores cercanos te oyen */
function startEmote(c, id) {
  if (!c || !c.alive || !c.onGround || c.swimming || c.disg || c.state !== 'ground') return false;
  const e = SHOP.emoteById(id); c.emote = { id: e.id, age: 0, dur: e.dur };
  if (c.isPlayer) initAudio();
  return true;
}
function botEmote(b, ids) { if (b && !b.isPlayer && Math.random() < 0.8) startEmote(b, pick(ids)); }
function whistle(c) {
  if (mode !== 'esc' || !hs || hs.phase !== 'seek' || c.role !== 'hider' || !c.alive || c.whistleCd > 0) return false;
  c.whistleCd = 15;
  GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 9, 0xffe28a, 0.8, true); GX.fx.sparks(V3(c.pos.x, c.pos.y + 2.1, c.pos.z), 14, 0xffe28a, 2, 0.08, -1, 0.7);
  sfxWhistle(c.pos);
  hs.pings.push({ x: c.pos.x, z: c.pos.z, t: time });
  for (const s of everyone) if (s.alive && s.role === 'seeker' && s.ai && !s.isPlayer && dist2(s, c) < 55 && !s.ai.chase) { s.ai.seenPos = c.pos.clone(); goalTo(s.ai, c.pos.x, c.pos.z, c.pos.y, 'search', null, 9); s.ai.sprint = true; s.ai.lookT = 0; }
  if (c.isPlayer) { stats.whistles++; banner('¡Silbaste! +15 monedas', 1.5, '', 'Los buscadores cercanos te oyeron'); }
  return true;
}
/* quedar afuera (sin luz, o tocar la lava): se vuelve espectador */
function knockOut(c, by, why) {
  if (!c.alive || c.out) return;
  c.alive = false; c.out = true; c.deathT = time; c.fly = null; c.grap = null;
  const p = V3(c.pos.x, c.pos.y + 1, c.pos.z);
  if (why === 'lava') { GX.fx.sparks(p, 40, 0xff7a20, 6, 0.12, 4, 0.8); GX.fx.puff(p, 0x4a3a30, 2.5, 1.2, 0.5, 0.7); }
  else { GX.fx.sparks(p, 50, 0xffe28a, 7, 0.12, 2, 1.0); GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 4, 0xffe28a, 0.7, true); }
  if (volAt(c.pos) > 0.2) sfxOut();
  if (mode === 'br') c.inv.forEach((it, i) => { if (it) spawnLoot(it, c.pos.x + Math.cos(i * 1.26) * 1.3, c.pos.z + Math.sin(i * 1.26) * 1.3, c.pos.y); });
  c.inv = [null, null, null, null, null];
  const n = aliveCount();
  c.place = n + 1;
  let line;
  if (why === 'lava') line = c.isPlayer ? 'Tocaste la lava' : `${esc(dispName(c))} tocó la lava`;
  else if (why === 'storm') line = c.isPlayer ? 'La tormenta te apagó' : `${esc(dispName(c))} se apagó en la tormenta`;
  else if (why === 'dark') line = c.isPlayer ? 'Se te terminó la luz' : `${esc(dispName(c))} se quedó sin luz`;
  else line = by && by.isPlayer ? `Le sacaste la última luz a ${esc(dispName(c))}` : c.isPlayer ? `${esc(dispName(by))} te sacó la última luz` : `${esc(dispName(by))} apagó a ${esc(dispName(c))}`;
  feed(line, c.isPlayer || (by && by.isPlayer), true);
  if (by && by.isPlayer) { stats.outs++; ecoGain(30); }
  if (c.isPlayer) {
    matchOver = true; endTimer = 3;
    result = { win: false, place: n + 1, why, by: by ? dispName(by) : null };
    banner(why === 'lava' ? '¡Tocaste la lava!' : '¡Te quedaste sin luz!', 3, 'rsb', `Puesto #${n + 1}`);
  }
  if (player && player.alive && [25, 10, 5, 3, 2].includes(n) && !aliveAnnounced[n]) { aliveAnnounced[n] = true; banner(n === 2 ? '¡Quedan 2!' : `Quedan ${n}`, 2); }
}

/* ---------- recoger monedas, orbes y cajas ---------- */
function pickups(c) {
  if (!c.alive || c.state === 'blimp' || c.decoy) return;
  const owner = c.isClone ? c.owner : c;
  const x = c.pos.x, z = c.pos.z, y = c.pos.y;
  if (coinF) coinF.near(x, z, 2.2, (it) => {
    if ((it.x - x) ** 2 + (it.z - z) ** 2 > coinF.r * coinF.r * (it.big || 1) || Math.abs(it.y - y) > 2.6) return;
    coinF.take(it); owner.coins += it.val; owner.score += mode === 'tesoro' ? it.val : 0;
    if (owner.isPlayer) { stats.coins += it.val; ecoGain(it.val > 1 ? 8 : 1.2); sfxCoin(it.val > 1); if (it.val > 1) dmgNumber(V3(it.x, it.y + 2, it.z), `+${it.val}`, 'h'); }
    if (it.gran) granTaken(it, owner);
  });
  if (orbF && mode === 'br') orbF.near(x, z, 2.2, (it) => {
    if ((it.x - x) ** 2 + (it.z - z) ** 2 > orbF.r * orbF.r || Math.abs(it.y - y) > 2.6 || owner.luz >= LUZ_CAP) return;
    orbF.take(it); owner.luz = Math.min(LUZ_CAP, owner.luz + it.val);
    if (owner.isPlayer) { ecoGain(2); sfxOrb(); dmgNumber(V3(it.x, it.y + 2, it.z), `+${it.val} luz`, 'heal'); }
  });
  if (boxF && mode === 'carrera' && !c.isClone) boxF.near(x, z, 2.4, (it) => {
    if ((it.x - x) ** 2 + (it.z - z) ** 2 > boxF.r * boxF.r || Math.abs(it.y - y) > 3) return;
    if (!c.inv.includes(null)) return;
    boxF.take(it); const g = gadgetOfRarity(weighted([0.3, 0.3, 0.22, 0.1, 0.06, 0.02])); giveItem(c, g);
    GX.fx.sparks(V3(it.x, it.y + 1.2, it.z), 16, 0xffd23f, 4, 0.1, 1, 0.5);
    if (c.isPlayer) { sfxPick(); renderSlots(); banner(GADGETS[g.type].n, 1.2, '', GADGETS[g.type].d); }
  });
}
function burst(field, x, y, z, n, val, r = 1.8) {
  if (!field) return;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), rr = r * rand(0.6, 1.1); const px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr; field.add(px, groundHeight(px, pz, y + 0.6), pz, val); }
}

/* ---------- construcción ---------- */

/* ---------- construcción ---------- */
function placeBuild(c, type) {
  let mi = c.buildMat;
  if (c.mats[MATS[mi].k] < 10) { const alt = MATS.findIndex((m) => c.mats[m.k] >= 10); if (alt < 0) { if (c.isPlayer) banner('Te faltan materiales · rompé árboles y piedras con clic', 1.8); return false; } mi = alt; }
  const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw);
  const fx = Math.abs(sx) > Math.abs(sz) ? Math.sign(sx) : 0, fz = fx ? 0 : Math.sign(sz) || 1;
  const cx = Math.floor(c.pos.x / G), cz = Math.floor(c.pos.z / G), baseY = c.pos.y - 0.12;
  const lvl = Math.round(baseY);
  const M = MATS[mi];
  let s, key, obj;
  if (type === 'wall') {
    let minX, maxX, minZ, maxZ;
    if (fx) { const ex = fx > 0 ? (cx + 1) * G : cx * G; minX = ex - 0.16; maxX = ex + 0.16; minZ = cz * G; maxZ = cz * G + G; key = `w${ex},${cz},x,${lvl}`; }
    else { const ez = fz > 0 ? (cz + 1) * G : cz * G; minZ = ez - 0.16; maxZ = ez + 0.16; minX = cx * G; maxX = cx * G + G; key = `w${cx},${ez},z,${lvl}`; }
    if (pieces.has(key)) return false;
    obj = new THREE.Mesh(PBOX, GX.buildMat(mi));
    obj.scale.set(maxX - minX, 4, maxZ - minZ); obj.position.set((minX + maxX) / 2, baseY + 2, (minZ + maxZ) / 2);
    obj.castShadow = obj.receiveShadow = true;
    s = { kind: 'box', minX, maxX, minZ, maxZ, minY: baseY, maxY: baseY + 4, baseY, res: null };
    world.add(obj); obj.updateMatrixWorld(true);
    addSolid(Object.assign(s, { piece: true, hp: M.hp, maxHp: M.hp, mi, key, obj }), [obj]);
  } else {
    const tcx = cx + fx, tcz = cz + fz;
    key = `r${tcx},${tcz},${lvl}`;
    if (pieces.has(key)) return false;
    obj = new THREE.Group(); obj.position.set(tcx * G + G / 2, baseY + 2, tcz * G + G / 2); obj.rotation.y = Math.atan2(fx, fz);
    const slab = new THREE.Mesh(PBOX, GX.buildMat(mi)); slab.scale.set(G, 0.25, G * Math.SQRT2); slab.rotation.x = -Math.PI / 4; slab.castShadow = slab.receiveShadow = true;
    obj.add(slab); world.add(obj); obj.updateMatrixWorld(true);
    s = { kind: 'ramp', cx: tcx, cz: tcz, fx, fz, baseY };
    addSolid(Object.assign(s, { piece: true, hp: M.hp, maxHp: M.hp, mi, key, obj }), [slab]);
  }
  pieces.set(key, s);
  s.meshes.forEach(camAdd);
  c.mats[M.k] -= 10;
  if (c.isPlayer) { stats.builds++; renderMats(); sfxBuild(); }
  GX.fx.puff(V3(obj.position.x, baseY + 0.4, obj.position.z), 0xc8b8a0, 2, 0.6, 0.3, 0.35);
  return true;
}

/* ---------- cofres, botín y avatares exclusivos ---------- */
function openSpecial(ch, c) {
  const mq = ch.tier === 6;
  const items = mq ? [makeGadget('alas'), makeGadget('jetpack'), gadgetOfRarity(4)] : [gadgetOfRarity(5), gadgetOfRarity(4)];
  items.forEach((it, i) => { const a = ch.rot + (i - (items.length - 1) / 2) * 0.8; const rr = ch.indoor ? 0.95 : 1.8; spawnLoot(it, ch.x + Math.sin(a) * rr, ch.z + Math.cos(a) * rr, ch.y); });
  burst(coinF, ch.x, ch.y, ch.z, mq ? 24 : 14, 1, ch.indoor ? 1.6 : 2.8);
  const p = V3(ch.x, ch.y + 0.7, ch.z), near = player ? Math.hypot(ch.x - player.pos.x, ch.z - player.pos.z) : 999;
  ch.burstT = 0;
  let prize = '';
  if (c.isPlayer) {
    stats.chests++; ecoGain(100);
    const pool = SHOP.EXCLUSIVE.filter((a) => (mq ? a.rar === 7 : a.rar === 6) && !SHOP.owns(a.id));
    if (pool.length) { const av = pick(pool); SHOP.grant(av.id); stats.unlocked.push(av.id); prize = `¡Avatar exclusivo: ${av.name}!`; }
    const bonus = (mq ? 1500 : 500) + (pool.length ? 0 : mq ? 1500 : 700);
    stats.bonus += bonus; prize += (prize ? ' · ' : '') + `+${bonus} monedas`;
  }
  if (ch.g.userData.pillar) ch.g.userData.pillar.material = ch.g.userData.pillar.material.clone();
  if (mq) {
    for (let i = 0; i < 7; i++) { GX.fx.ring(V3(ch.x, ch.y + 0.15 + i * 0.03, ch.z), 4 + i * 3.2, SHELL_COLS[i], 0.9 + i * 0.14, true); GX.fx.sparks(p, 40, SHELL_COLS[i], 15, 0.24, 4, 1.5); }
    GX.fx.bolt(V3(ch.x, ch.y + 110, ch.z), p, 0xffffff); GX.fx.boom(p, 9, 0xffffff, 'wave');
    for (const t of everyone) if (t !== c && t.alive && Math.hypot(t.pos.x - ch.x, t.pos.z - ch.z) < 9) knock(t, V3(t.pos.x - ch.x, 0, t.pos.z - ch.z).normalize(), 12, 7);
    if (near < 160) { slowMo(1.6); flash('mq'); camShake = Math.max(camShake, 1.3 * (1 - near / 160)); }
    sfxMythic();
    banner('¡¡COFRE ???!!', 4, 'rqb', c.isPlayer ? prize : `${dispName(c)} lo abrió`);
    feed(`${esc(dispName(c))} abrió el <span class="rq">cofre ???</span>`, true, true);
    if (mythic && mythic.chest === ch) mythic.phase = 'done';
  } else {
    for (let i = 0; i < 3; i++) GX.fx.ring(V3(ch.x, ch.y + 0.15, ch.z), 3 + i * 2.6, i === 1 ? 0x1a0408 : 0xff2b4e, 0.7 + i * 0.12, true);
    GX.fx.sparks(p, 70, 0xff2b4e, 12, 0.22, 5, 1.2); GX.fx.sparks(p, 30, 0x2a0a10, 6, 0.3, 2, 1.0); GX.fx.boom(p, 6, 0xff2b4e, 'wave');
    if (near < 90) { slowMo(0.7); flash('sec'); camShake = Math.max(camShake, 0.8 * (1 - near / 90)); }
    sfxSecret();
    banner('¡Cofre SECRETO!', 3.2, 'rsb', c.isPlayer ? prize : `${dispName(c)} lo abrió`);
    feed(`${esc(dispName(c))} abrió un ${rarSpan(6, 'cofre SECRETO')}`, c.isPlayer, true);
  }
}
function slowMo(sec) { slowT = Math.max(slowT, sec); timeScale = 0.3; }
function flash(kind) { const f = $('flash'); if (!f) return; f.className = ''; void f.offsetWidth; f.className = kind; }
function placeSpecials() {
  const fixed = secretSpots.filter((q) => q.fixed), opt = secretSpots.filter((q) => !q.fixed).sort(() => Math.random() - 0.5);
  const spots = [...fixed];
  while (spots.length < 3 && opt.length) spots.push(opt.pop());
  while (spots.length < 3) {
    if (WORLD_KIND === 'ciudad' && hideSpots.length) { const q = takeSpot(hideSpots); spots.push({ x: q.x, y: q.y, z: q.z, name: 'la ciudad' }); continue; }
    const P = pick(POIS.filter((q) => !q.mansion && !q.island)); const a = rand(0, 6.28); spots.push({ x: P.x + Math.cos(a) * 7, z: P.z + Math.sin(a) * 7, name: P.n });
  }
  spots.slice(0, 3).forEach((q) => { const ch = addChest(q.x, q.z, 'chest', q.rot ?? rand(0, 6.28), 5, q.y); ch.where = q.name; });
  let n = 0; try { n = +localStorage.getItem('eco_sinCofreMitico') || 0; } catch (e) { /* nada */ }
  const yes = mythicForce || Math.random() < 0.2 || n >= 7;
  try { localStorage.setItem('eco_sinCofreMitico', yes ? '0' : String(n + 1)); } catch (e) { /* nada */ }
  mythicForce = false; mythic = null;
  if (!yes) return;
  const cands = POIS.filter((q) => !q.mansion && !q.island && !q.peak);
  const P = pick(cands); let x = P.x, z = P.z;
  for (let i = 0; i < 40; i++) {
    const a = rand(0, 6.28), r = rand(3, P.r * 0.6), xx = P.x + Math.cos(a) * r, zz = P.z + Math.sin(a) * r, th = terrainH(xx, zz);
    if (th > 1 && groundHeight(xx, zz, th + 30) <= th + 0.3 && chests.every((c2) => Math.hypot(c2.x - xx, c2.z - zz) > 6) && nearSolids(xx, zz).every((q) => q.kind !== 'box' || xx < q.minX - 3 || xx > q.maxX + 3 || zz < q.minZ - 3 || zz > q.maxZ + 3)) { x = xx; z = zz; break; }
  }
  mythic = { x, z, y: groundHeight(x, z, terrainH(x, z) + 1), name: P.n, phase: 'wait', t0: (blimp ? blimp.dur : 0) + rand(20, 45), chest: null, meteor: null };
}

function updateMythic(dt) {
  const M = mythic; if (!M) return;
  if (M.phase === 'wait' && time >= M.t0) {
    M.phase = 'meteor'; M.mt = 0; M.from = V3(M.x + 140, M.y + 280, M.z - 100);
    M.meteor = new THREE.Mesh(SPH, glowMat(0xffffff)); M.meteor.scale.setScalar(2.2); world.add(M.meteor);
    banner('¡Algo cae del cielo!', 2.6, 'rqb', `Sobre ${M.name}`); sfxRumble();
    feed(`<span class="rq">Algo brillante cae sobre ${esc(M.name)}…</span>`, true, true);
  }
  if (M.phase === 'meteor') {
    M.mt += dt; const k = Math.min(1, M.mt / 2.8), e = k * k;
    const p = V3().lerpVectors(M.from, V3(M.x, M.y, M.z), e); M.meteor.position.copy(p);
    M.meteor.material = glowMat(SHELL_COLS[Math.floor(time * 14) % 7]);
    GX.fx.sparks(p, 8, SHELL_COLS[randi(0, 6)], 6, 0.4, 0, 0.9); if (Math.random() < 0.6) GX.fx.puff(p, 0xf0e8ff, 5, 1.6, 0, 0.32);
    if (k >= 1) {
      world.remove(M.meteor); M.phase = 'rise'; M.rt = 0;
      const c0 = V3(M.x, M.y + 0.5, M.z);
      for (let i = 0; i < 6; i++) { GX.fx.ring(V3(M.x, M.y + 0.2 + i * 0.03, M.z), 7 + i * 5, SHELL_COLS[i], 0.9 + i * 0.15, true); GX.fx.sparks(c0, 45, SHELL_COLS[i], 22, 0.3, 9, 1.4); }
      GX.fx.boom(c0, 12, 0xffffff, 'big');
      for (const t of everyone) if (t.alive && t.state === 'ground' && Math.hypot(t.pos.x - M.x, t.pos.z - M.z) < 14) knock(t, V3(t.pos.x - M.x, 0, t.pos.z - M.z).normalize(), 20, 10);
      const near = player ? Math.hypot(M.x - player.pos.x, M.z - player.pos.z) : 999;
      if (near < 220) { camShake = Math.max(camShake, 1.4 * (1 - near / 220)); flash('mq'); }
      sfxBoom(c0, 'big'); sfxMythic();
      M.chest = addChest(M.x, M.z, 'chest', rand(0, 6.28), 6, M.y - 1.4); M.chest.y = M.y; M.chest.indoor = false; M.chest.region = null; M.chest.locked = true; M.chest.where = M.name;
      banner('¡APARECIÓ UN COFRE ???!', 4, 'rqb', `En ${M.name} · seguí la columna de luz`);
    }
  }
  if (M.phase === 'rise') {
    M.rt += dt; const k = Math.min(1, M.rt / 2.4), ch = M.chest;
    ch.g.position.y = M.y - 1.4 + 1.4 * (1 - (1 - k) ** 3); ch.g.rotation.y += dt * (1 - k) * 4;
    if (Math.random() < 0.7) GX.fx.sparks(V3(M.x + rand(-1.2, 1.2), M.y + 0.1, M.z + rand(-1.2, 1.2)), 3, SHELL_COLS[randi(0, 6)], 3, 0.2, -6, 0.8);
    if (k >= 1) { M.phase = 'idle'; ch.locked = false; }
  }
}
function openChest(ch, c) {
  if (ch.open || ch.falling || ch.locked) return;
  ch.open = true; ch.openT = 0;
  const T = CHEST_T[ch.tier];
  if (ch.tier >= 5) { openSpecial(ch, c); return; }
  const items = [randLootItem(ch.kind === 'supply' ? 'supply' : 'chest', ch.tier)];
  if (Math.random() < T.extra) items.push(randLootItem('chest', ch.tier));
  if (ch.kind === 'supply') items.push(randLootItem('supply'));
  if (ch.glow.userData.beam) ch.glow.userData.beam.visible = false;
  const rr = ch.indoor ? 0.9 : 1.7; items.forEach((it, i) => { const a = ch.rot + (i - (items.length - 1) / 2) * 0.75; spawnLoot(it, ch.x + Math.sin(a) * rr, ch.z + Math.cos(a) * rr, ch.y); });
  burst(coinF, ch.x, ch.y, ch.z, (mode === 'tesoro' ? 8 : 3) + ch.tier * 3 + (ch.kind === 'supply' ? 6 : 0), 1, ch.indoor ? 1.3 : 2.4);
  if (mode === 'br') burst(orbF, ch.x, ch.y, ch.z, 2 + ch.tier, 15, ch.indoor ? 1.1 : 2);
  if (ch.gran) burst(coinF, ch.x, ch.y, ch.z, 1, 40, 0.1);
  if (c.isPlayer) { stats.chests++; ecoGain(25 + ch.tier * 10); sfxChest(ch.tier); if (ch.tier >= 2) banner(`¡Cofre ${T.n}!`, 1.6); }
}
const sameRoom = (c, o) => regionAt(c.pos.x, c.pos.y + 0.1, c.pos.z) === o.region || Math.hypot(o.x - c.pos.x, o.z - c.pos.z) < 1.2;
function findInteract(c) {
  let best = null, bd = 1e9;
  for (const ch of chests) {
    if (ch.open || ch.falling || ch.locked) continue;
    const d = Math.hypot(ch.x - c.pos.x, ch.z - c.pos.z);
    if (d < 2.7 && Math.abs(ch.y - c.pos.y) < 2.5 && d < bd && sameRoom(c, ch)) { bd = d; best = { ch }; }
  }
  for (const L of loot) {
    if (!L.alive) continue;
    const d = Math.hypot(L.x - c.pos.x, L.z - c.pos.z);
    if (d < 2.3 && Math.abs(L.y - c.pos.y) < 2.5 && d < bd && sameRoom(c, L)) { bd = d; best = { L }; }
  }
  return best;
}
function playerTake(L) {
  const p = player, item = L.item;
  const left = giveItem(p, item);
  if (left === null) removeLoot(L);
  else {
    const si = p.sel >= 0 ? p.sel : 0, old = p.inv[si];
    if (old && old.active) return;
    p.inv[si] = item; removeLoot(L);
    if (old) spawnLoot(old, p.pos.x + rand(-0.6, 0.6), p.pos.z + rand(-0.6, 0.6), p.pos.y);
  }
  if (p.sel === -1) { const i = p.inv.findIndex((x) => x && x.type === item.type); if (i >= 0) p.sel = i; }
  sfxPick(); renderSlots();
  banner(GADGETS[item.type].n, 1.3, '', GADGETS[item.type].d);
}
const botWants = (b, item) => b.inv.includes(null) || b.inv.some((it) => it && it.type === item.type && !it.active);
function botTake(b, L) { if (giveItem(b, L.item) === null) removeLoot(L); }
function harvest(c) {
  c.swingT = c.swingDur = 0.42;
  const { o, d } = aimRay();
  const hit = castRay(o, d, 3.9, c, false);
  if (!hit || !hit.solid) return;
  const s = hit.solid;
  if (s.piece) { impact(hit.point, surfaceKind(s)); hitSolid(s, 60); return; }
  if (!s.res) return;
  s.hp -= 60;
  const gain = YIELD[s.res];
  c.mats[s.res] = Math.min(999, c.mats[s.res] + gain);
  dmgNumber(hit.point.clone().add(V3(0, 0.6, 0)), `+${gain} ${MATS.find((m) => m.k === s.res).n}`, 'm');
  impact(hit.point, surfaceKind(s));
  sNoise(0.3, 0.08, s.res === 'wood' ? 600 : 1800);
  if (s.hp <= 0) { GX.fx.puff(V3(s.x ?? hit.point.x, hit.point.y, s.z ?? hit.point.z), 0xb8a890, 3.5, 1.3, 0.6, 0.6); removeSolid(s); }
  renderMats();
}

/* ---------- tormenta y dirigible ---------- */
function initStorm(extra) {
  const a = rand(0, 6.28), d = rand(0, 150);
  storm = { cx: 0, cz: 0, r: 780, phase: 0, mode: 'wait', t: PHASES[0].wait + extra, dps: PHASES[0].dps, nx: Math.cos(a) * d, nz: Math.sin(a) * d, nr: PHASES[0].nr, sx: 0, sz: 0, sr: 780 };
}
function updateStorm(dt) {
  if (storm.mode === 'final') return;
  storm.t -= dt;
  const P = PHASES[storm.phase];
  if (storm.mode === 'wait' && storm.t <= 0) {
    storm.mode = 'shrink'; storm.t = P.shrink; storm.sx = storm.cx; storm.sz = storm.cz; storm.sr = storm.r; storm.dps = P.dps;
    if (player.alive) banner('¡La tormenta se está cerrando!', 2.5);
  } else if (storm.mode === 'shrink') {
    const k = 1 - Math.max(0, storm.t) / P.shrink;
    storm.cx = lerp(storm.sx, storm.nx, k); storm.cz = lerp(storm.sz, storm.nz, k); storm.r = lerp(storm.sr, storm.nr, k);
    if (storm.t <= 0) {
      storm.phase++;
      if (storm.phase < PHASES.length) {
        const Q = PHASES[storm.phase], a = rand(0, 6.28), d = rand(0, Math.max(0, storm.r - Q.nr) * 0.9);
        let nx = storm.cx + Math.cos(a) * d, nz = storm.cz + Math.sin(a) * d;
        const L = Math.hypot(nx, nz); if (L > 380) { nx *= 380 / L; nz *= 380 / L; }
        Object.assign(storm, { mode: 'wait', t: Q.wait, nx, nz, nr: Q.nr, dps: Q.dps });
        spawnSupply();
      } else storm.mode = 'final';
    }
  }
}
function spawnSupply() {
  for (let i = 0; i < 20; i++) {
    const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * storm.nr * 0.6, x = storm.nx + Math.cos(a) * r, z = storm.nz + Math.sin(a) * r;
    if (terrainH(x, z) < 1.5 || groundHeight(x, z, 999) > terrainH(x, z) + 0.5) continue;
    addChest(x, z, 'supply');
    if (player.alive) feed('Cayó un suministro dentro de la zona', true);
    return;
  }
}
function initBlimp() {
  const a = rand(0, Math.PI * 2), R = 640;
  const p0 = V3(-Math.cos(a) * R, 170, -Math.sin(a) * R), p1 = V3(Math.cos(a) * R, 170, Math.sin(a) * R);
  blimp = { p0, p1, t: 0, dur: (2 * R) / 32, active: true, pos: p0.clone(), yaw: Math.atan2(p1.x - p0.x, p1.z - p0.z) };
  blimpMesh.visible = true; blimpMesh.position.copy(p0); blimpMesh.rotation.y = blimp.yaw;
}
function pathParam(x, z) {
  const ax = blimp.p0.x, az = blimp.p0.z, bx = blimp.p1.x - ax, bz = blimp.p1.z - az;
  return clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz), 0.03, 0.97);
}
function jumpOut(c) {
  c.state = 'fall'; c.pos.copy(blimp.pos).add(V3(rand(-1, 1), -6, rand(-1, 1))); c.vel.set(0, 0, 0);
  c.h.root.visible = true;
  if (c.isPlayer) { bigMap = false; $('mapbox').classList.remove('big'); banner('Planea con WASD hacia donde quieras caer', 2.5); }
}
function updateBlimp(dt) {
  for (const pr of blimpMesh.userData.props) pr.rotation.z += dt * 18;
  if (!blimp.active) { if (blimpMesh.visible) { blimpMesh.position.addScaledVector(V3(Math.sin(blimp.yaw), 0, Math.cos(blimp.yaw)), 32 * dt); if (time > blimp.dur + 16) blimpMesh.visible = false; } return; }
  blimp.t += dt;
  const k = blimp.t / blimp.dur;
  blimp.pos.lerpVectors(blimp.p0, blimp.p1, Math.min(1, k));
  blimpMesh.position.copy(blimp.pos);
  for (const c of everyone) if (c.state === 'blimp') { c.pos.copy(blimp.pos); c.h.root.visible = false; }
  if (k >= 1) { blimp.active = false; for (const c of everyone) if (c.state === 'blimp') jumpOut(c); }
}

/* ---------- física ---------- */
function physics(c, dt) {
  const wasGround = c.onGround;
  if (c.grap) {
    const dv = c.grap.p.clone().sub(c.pos).sub(V3(0, 1, 0)), L = dv.length(); c.grap.t += dt;
    if (L < 2.4 || c.grap.t > 2.4 || !c.alive) { c.vel.y = Math.max(c.vel.y, 8); c.grap = null; c.glideAuto = true; }
    else { c.vel.copy(dv.divideScalar(L).multiplyScalar(32)); c.onGround = false; GX.fx.beam(V3(c.pos.x, c.pos.y + 1.4, c.pos.z), c.grap.p, 0xd8dde2, 0.018, 0.03); }
  }
  if (c.grap) { /* lo lleva la cuerda */ }
  else if (c.fly) {
    const F = c.fly, jet = F.kind === 'jetpack';
    F.t -= dt;
    const target = c.flyUp ? (jet ? 9 : 7.5) : jet ? -4 : -1.4;
    c.vel.y = lerp(c.vel.y, target, Math.min(1, (c.flyUp ? 5 : 2.5) * dt));
    if (Math.random() < dt * (jet ? 30 : 12)) { const bx = c.pos.x - Math.sin(c.yaw) * 0.35, bz = c.pos.z - Math.cos(c.yaw) * 0.35; GX.fx.sparks(V3(bx, c.pos.y + 1.0, bz), 2, jet ? 0xff9a2a : 0x9ad8ff, 1.5, 0.12, jet ? -8 : -2, 0.35); }
    if (F.t <= 0) { c.fly = null; c.glideAuto = true; }
  }
  else if (c.state === 'ground') c.vel.y -= GRAV * dt;
  else if (c.state === 'fall') c.vel.y = -34;
  else if (c.state === 'glide') c.vel.y = -7.5;
  c.pos.addScaledVector(c.vel, dt);
  if (c.kb.lengthSq() > 0.01) { c.pos.x += c.kb.x * dt; c.pos.z += c.kb.z * dt; c.kb.multiplyScalar(Math.exp(-3.2 * dt)); }
  const r = Math.hypot(c.pos.x, c.pos.z);
  const RB = WORLD / 2 - 14; if (r > RB) { c.pos.x *= RB / r; c.pos.z *= RB / r; }
  if (c.pos.y > 260) { c.pos.y = 260; c.vel.y = Math.min(0, c.vel.y); }
  collide(c);
  if (c.emote) { c.emote.age += dt; if (c.emote.age > c.emote.dur || !c.onGround || Math.hypot(c.vel.x, c.vel.z) > 1.4 || !c.alive) c.emote = null; }
  const g = groundHeight(c.pos.x, c.pos.z, c.pos.y), rH = raftHit;
  if (c.pos.y <= g || (wasGround && c.vel.y <= 0 && c.pos.y - g < 0.6 && !c.fly)) {
    c.pos.y = g; if (c.vel.y < 0) c.vel.y = 0; c.onGround = true; c.glideAuto = false;
    c.raft = rH; if (rH) { c.pos.x += rH.vx * dt; c.pos.z += rH.vz * dt; }
    if (c.state !== 'ground') { if (c.isPlayer) camShake = 0.35; c.state = 'ground'; c.h.glider.visible = false; if (g > SWIM_Y + 0.01) GX.fx.puff(V3(c.pos.x, c.pos.y + 0.25, c.pos.z), 0xc8b89a, 2.4, 1.1, 0.4, 0.45); if (c.isPlayer && !landedAnnounced && mode === 'br') { landedAnnounced = true; banner('Juntá luz, abrí cofres y no te apagues', 2.8); } }
  } else { c.onGround = false; c.raft = null; }
  if (c.state === 'ground' && c.glideAuto && !c.onGround && !c.fly && !c.grap && c.vel.y < -4 && c.pos.y - g > 5) { c.state = 'glide'; c.h.glider.visible = true; c.glideAuto = false; }
  if (c.state === 'fall' && c.pos.y - terrainH(c.pos.x, c.pos.z) < 46) { c.state = 'glide'; c.h.glider.visible = true; }
  const th = terrainH(c.pos.x, c.pos.z);
  const wasSwim = c.swimming;
  c.swimming = c.state === 'ground' && !c.fly && th < WATER_Y - SWIM_DEPTH && c.pos.y < SWIM_Y + 0.25 && lavaY < WATER_Y;
  c.inWater = !c.swimming && th < -0.1 && c.pos.y < 0.3 && lavaY < WATER_Y;
  if (c.swimming) {
    c.splashT = (c.splashT || 0) - dt;
    const mv = Math.hypot(c.vel.x, c.vel.z);
    if (!wasSwim || (mv > 1 && c.splashT <= 0)) { c.splashT = 0.45; GX.fx.puff(V3(c.pos.x + Math.sin(c.yaw) * 0.8, WATER_Y + 0.1, c.pos.z + Math.cos(c.yaw) * 0.8), 0xe8f2f6, wasSwim ? 0.9 : 2.2, 0.7, 0.3, wasSwim ? 0.4 : 0.6); }
  }
  /* lava: la burbuja flota; si no, quedás afuera */
  if (mode === 'lava' && lava && lava.on && c.alive && real(c) && c.pos.y < lavaY + 0.05) {
    if (c.escT > 0) { c.pos.y = lavaY + 0.05; c.vel.y = Math.max(0, c.vel.y); c.onGround = true; c.state = 'ground'; }
    else knockOut(c, null, 'lava');
  }
}
function timers(c, dt) {
  c.swingT = Math.max(0, c.swingT - dt);
  c.whistleCd = Math.max(0, (c.whistleCd || 0) - dt);
  c.useCd = Math.max(0, c.useCd - dt); c.tagCd = Math.max(0, c.tagCd - dt); c.protT = Math.max(0, c.protT - dt); c.frozenT = Math.max(0, c.frozenT - dt);
  if (c.turboT > 0) { c.turboT -= dt; if (c.onGround && Math.random() < dt * 14) GX.fx.sparks(V3(c.pos.x, c.pos.y + 0.15, c.pos.z), 2, 0xffd23f, 1.2, 0.1, -2, 0.35); }
  if (c.capaT > 0) { c.capaT -= dt; if (c.capaT <= 0) GX.setHolo(c.h, false); }
  if (c.escT > 0) c.escT -= dt;
  if (c.radarT > 0) c.radarT -= dt;
  const moving = Math.hypot(c.vel.x, c.vel.z) > 0.6;
  c.stillT = moving ? 0 : c.stillT + dt;
  if (c.escT > 0 || c.bub) {
    if (!c.bub) { c.bub = new THREE.Mesh(SPH, BUBBLE); c.bub.scale.setScalar(1.25); c.bub.position.y = 1; c.h.root.add(c.bub); }
    c.bub.visible = c.escT > 0; if (c.escT > 0) c.bub.scale.setScalar(1.25 + Math.sin(time * 6) * 0.04);
  }
  if (mode === 'br' && storm && c.alive && real(c)) {
    if (c.state === 'ground') { c.luz -= dt * 0.2; if (c.luz <= 0) { c.luz = 0; knockOut(c, null, 'dark'); return; } }
    if (Math.hypot(c.pos.x - storm.cx, c.pos.z - storm.cz) > storm.r && c.state === 'ground' && c.escT <= 0) {
      c.stormAcc += dt;
      if (c.stormAcc >= 1) { c.stormAcc -= 1; c.luz -= storm.dps; if (c.isPlayer) hurtFlash = Math.min(1, hurtFlash + 0.2); if (c.luz <= 0) { c.luz = 0; knockOut(c, null, 'storm'); } }
    } else c.stormAcc = 0;
  }
}


/* ---------- jugador ---------- */
function aimRay() {
  const hx = player.pos.x, hy = player.pos.y + 1.6, hz = player.pos.z;
  const t0 = Math.max(0, (hx - camPos.x) * camFwd.x + (hy - camPos.y) * camFwd.y + (hz - camPos.z) * camFwd.z);
  return { o: camPos.clone().addScaledVector(camFwd, t0), d: camFwd.clone() };
}
const seekerBlind = (c) => mode === 'esc' && hs && hs.phase === 'hide' && c.role === 'seeker';
function speedOf(c, sprint) {
  let sp = sprint ? 10.4 : 7;
  if (c.pers && !c.isPlayer) sp *= c.pers.speed;
  if (c.turboT > 0) sp *= 1.55;
  if (mode === 'esc' && c.role === 'seeker') sp *= 1.06;
  if (c.disg) sp = Math.min(sp, 2.6);
  if (c.inWater) sp *= 0.6;
  if (c.swimming) sp = sprint ? 4.6 : 3.4;
  return sp;
}
function updatePlayer(dt) {
  const p = player; if (!p.alive || p.state === 'blimp') return;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -Math.cos(yaw), rz = Math.sin(yaw);
  let mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const tm = touchMove.on ? Math.hypot(touchMove.x, touchMove.y) : 0;
  if (tm > 0.18) { mx = touchMove.x; mz = touchMove.y; }
  let wx = fx * mz + rx * mx, wz = fz * mz + rz * mx; const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
  if (p.state === 'fall' || p.state === 'glide') {
    const sp = p.state === 'fall' ? 22 : 12; p.vel.x = wx * sp; p.vel.z = wz * sp;
    if (wl > 0) p.yaw += angDiff(p.yaw, Math.atan2(wx, wz)) * Math.min(1, 8 * dt);
    return;
  }
  p.yaw = yaw;
  if (p.frozenT > 0 || seekerBlind(p) || (race && race.phase === 'count') || (mode === 'lava' && lava && lava.phase === 'count' && false)) { p.vel.x = 0; p.vel.z = 0; mouseEdge = false; return; }
  if (p.grap) { mouseEdge = false; return; }
  const shift = keys.ShiftLeft || keys.ShiftRight || tm > 0.93;
  if (p.fly) {
    p.flyUp = !!keys.Space;
    const sp = p.fly.kind === 'alas' ? (shift ? 24 : 15) : 11;
    p.vel.x = lerp(p.vel.x, wx * sp, Math.min(1, 4 * dt)); p.vel.z = lerp(p.vel.z, wz * sp, Math.min(1, 4 * dt));
  } else {
    if (keys.Space && !p.onGround && p.vel.y < 1 && p.pos.y - groundHeight(p.pos.x, p.pos.z, p.pos.y) > 7) { p.state = 'glide'; p.h.glider.visible = true; p.kb.set(0, 0, 0); return; }
    const sp = speedOf(p, shift && mz > 0);
    p.vel.x = lerp(p.vel.x, wx * sp, Math.min(1, 16 * dt)); p.vel.z = lerp(p.vel.z, wz * sp, Math.min(1, 16 * dt));
    if (keys.Space && p.onGround && !p.swimming && !p.disg) { p.vel.y = 9.2; p.onGround = false; }
  }
  if (p.disg && wl > 0 && p.stillT === 0 && Math.random() < dt * 2) GX.fx.puff(V3(p.pos.x, p.pos.y + 0.2, p.pos.z), 0xd8d0c0, 0.6, 0.5, 0.2, 0.3);
  p.stepT -= dt * Math.hypot(p.vel.x, p.vel.z);
  if (p.onGround && p.stepT <= 0) { p.stepT = 3.2; if (Math.hypot(p.vel.x, p.vel.z) > 9) { const w = splatAt(p.pos.x, p.pos.z); if (w[1] + w[2] > 0.4) GX.fx.puff(V3(p.pos.x, p.pos.y + 0.15, p.pos.z), w[2] > w[1] ? 0xdccaa0 : 0xa8916e, 0.9, 0.7, 0.25, 0.35); } }
  if (mouseEdge) {
    mouseEdge = false;
    const it = held(p);
    if (it && it.kind === 'g') useGadget(p, p.sel);
    else if (!tryTag(p) && MODES[mode].build && !p.swimming) harvest(p);
  } else if (mouseDown && p.sel === -1 && MODES[mode].build && p.swingT <= 0 && !p.swimming && !tagTarget(p)) harvest(p);
  ecoE = Math.min(100, ecoE + dt * 0.5);
}
function onKey(code) {
  const p = player; if (!p) return;
  if (code === 'Space' && p.state === 'blimp' && blimp && blimp.active) { jumpOut(p); return; }
  if (code === 'KeyM') { bigMap = !bigMap; $('mapbox').classList.toggle('big', bigMap); return; }
  if (!p.alive) { if (code === 'Space' || code === 'KeyE') spectateNext(); return; }
  if (code.startsWith('Digit')) { const n = +code.slice(5); if (n >= 1 && n <= 5 && p.inv[n - 1]) selectSlot(p, n - 1); }
  else if (code === 'KeyF') selectSlot(p, -1);
  else if (code === 'KeyE' && mode === 'tesoro' && tesoro && tesoro.X && !tesoro.dug && p.clue >= 3 && Math.hypot(tesoro.X.x - p.pos.x, tesoro.X.z - p.pos.z) < 2.8) digTreasure(p);
  else if (code === 'KeyE') { const f = findInteract(p); if (f) { if (f.ch) openChest(f.ch, p); else playerTake(f.L); } }
  else if (code === 'KeyQ' && MODES[mode].build && p.state === 'ground' && !p.swimming) placeBuild(p, 'wall');
  else if (code === 'KeyC' && MODES[mode].build && p.state === 'ground' && !p.swimming) placeBuild(p, 'ramp');
  else if (code === 'KeyV' && MODES[mode].build) { p.buildMat = (p.buildMat + 1) % 3; renderMats(); }
  else if (code === 'KeyG') deployEco();
  else if (code === 'KeyB') startEmote(p, SHOP.wallet().emote);
  else if (code === 'KeyR' && mode === 'carrera' && p.alive && !p.finishT) backToTrack(p);
  else if (code === 'KeyH') { if (!whistle(p) && mode === 'esc' && p.role === 'hider' && p.whistleCd > 0) banner(`Podés volver a silbar en ${Math.ceil(p.whistleCd)} s`, 1.2); }
}
let spectating = null;
function spectateNext() {
  const alive = everyone.filter((c) => c.alive && real(c) && c !== spectating);
  if (alive.length) { spectating = pick(alive); banner(`Mirando a ${spectating.name}`, 1.4); }
}

/* ---------- Ranura Eco: tu copia te ayuda distinto en cada modo ---------- */
const ECO_HINT = { br: 'juntá luz y abrí cofres', esc: 'encontrá o esquivá', carrera: 'pasá aros', tesoro: 'juntá monedas', lava: 'juntá materiales' };
function placeRampAt(cx, cz, fx, fz, baseY, mi = 0) {
  const key = `r${cx},${cz},${Math.round(baseY)}`;
  if (pieces.has(key)) return false;
  const obj = new THREE.Group(); obj.position.set(cx * G + G / 2, baseY + 2, cz * G + G / 2); obj.rotation.y = Math.atan2(fx, fz);
  const slab = new THREE.Mesh(PBOX, GX.buildMat(mi)); slab.scale.set(G, 0.25, G * Math.SQRT2); slab.rotation.x = -Math.PI / 4; slab.castShadow = slab.receiveShadow = true;
  obj.add(slab); world.add(obj); obj.updateMatrixWorld(true);
  const s = { kind: 'ramp', cx, cz, fx, fz, baseY };
  addSolid(Object.assign(s, { piece: true, hp: MATS[mi].hp, maxHp: MATS[mi].hp, mi, key, obj }), [slab]);
  pieces.set(key, s); s.meshes.forEach(camAdd);
  GX.fx.puff(V3(obj.position.x, baseY + 0.4, obj.position.z), 0xbff8f4, 2, 0.6, 0.3, 0.35);
  return true;
}
function ecoStairs(p) {
  const sx = Math.sin(yaw), sz = Math.cos(yaw);
  const fx = Math.abs(sx) > Math.abs(sz) ? Math.sign(sx) : 0, fz = fx ? 0 : Math.sign(sz) || 1;
  let cx = Math.floor(p.pos.x / G), cz = Math.floor(p.pos.z / G), y = p.pos.y - 0.12;
  for (let k = 0; k < 5; k++) { cx += fx; cz += fz; placeRampAt(cx, cz, fx, fz, y, 2); y += 4; }
}
function deployEco() {
  const p = player;
  if (ecoE < 100) { banner(`Ranura Eco al ${Math.floor(ecoE)}% · ${ECO_HINT[mode]}`, 1.8); return; }
  if (p.state !== 'ground' || !p.alive || clones.some((c) => c.alive)) return;
  ecoE = 0; stats.ecos++; sfxEco();
  GX.fx.sparks(p.pos.clone().add(V3(0, 1, 0)), 40, 0x46f2e2, 5, 0.1, 2, 0.8);
  if (mode === 'carrera') { p.turboT = Math.max(p.turboT, 7); banner('Estela Eco · ¡a toda velocidad!', 2.2, 'eco'); renderSlots(); return; }
  if (mode === 'lava') { ecoStairs(p); banner('Tu Eco te armó una escalera de metal', 2.4, 'eco'); renderSlots(); return; }
  if (mode === 'esc' && p.role === 'hider') { spawnDecoy(p, 16); banner('Tu Eco salió a distraer a los buscadores', 2.4, 'eco'); renderSlots(); return; }
  const c = makeChar({ name: 'Eco', isClone: true, owner: p, pal: p.pal });
  c.state = 'ground'; c.onGround = true; c.role = p.role;
  c.pos.set(p.pos.x - Math.cos(yaw) * 1.6, p.pos.y + 0.2, p.pos.z + Math.sin(yaw) * 1.6);
  c.yaw = yaw; c.life = 18;
  c.ai = newAI(PERS.equilibrado); c.ai.job = mode === 'esc' ? 'hunt' : 'collect';
  clones.push(c);
  banner(c.ai.job === 'hunt' ? 'Tu Eco sale a buscar con vos' : 'Tu Eco junta todo lo que encuentra para vos', 2.4, 'eco');
  renderSlots();
}


/* ---------- IA de los Ecos rivales ---------- */
function newAI(pers) {
  return { pers, think: rand(0, 0.3), goal: null, goalType: '', goalRef: null, goalExp: 0, chase: null, chaseUntil: 0, lastSeen: -99, seenPos: null, flee: null, fleeing: 0, spot: null, hold: false, sprint: false, arrived: false, lookT: 0, lx: 0, lz: 0, stuckT: 0, stuckCount: 0, dodge: 0, dodgeDir: 1, job: '', climb: null, buildT: 0, fooled: -99, flyUp: false };
}
function goalTo(ai, x, z, y, type, ref, exp = 15) { ai.goal = { x, z, y }; ai.goalType = type; ai.goalRef = ref || null; ai.goalExp = time + exp; ai.arrived = false; }
function botAim(b) {
  const g = b.ai && (b.ai.chase ? b.ai.chase.pos : b.ai.goal);
  const o = V3(b.pos.x, b.pos.y + 1.6, b.pos.z);
  const tgt = g ? V3(g.x, (g.y ?? terrainH(g.x, g.z)) + 4, g.z) : V3(b.pos.x + Math.sin(b.yaw) * 30, b.pos.y + 10, b.pos.z + Math.cos(b.yaw) * 30);
  return { o, d: tgt.sub(o).normalize() };
}
const hasG = (b, type) => b.inv.some((it) => it && it.type === type && !it.active);
function botUse(b, type) { const i = b.inv.findIndex((it) => it && it.type === type && !it.active); return i >= 0 && useGadget(b, i); }
function grabNear(b) {
  for (const L of loot) {
    if (!L.alive) continue;
    const dx = L.x - b.pos.x, dz = L.z - b.pos.z;
    if (dx * dx + dz * dz < 5 && Math.abs(L.y - b.pos.y) < 2 && botWants(b, L.item) && sameRoom(b, L)) { botTake(b, L); break; }
  }
  for (const ch of chests) if (!ch.open && !ch.falling && !ch.locked && Math.hypot(ch.x - b.pos.x, ch.z - b.pos.z) < 2.4 && Math.abs(ch.y - b.pos.y) < 2.5 && sameRoom(b, ch)) { openChest(ch, b); b.ai.goal = null; break; }
}
function nearestChest(b, maxD, inZone = null) {
  let best = null, bd = maxD;
  for (const ch of chests) {
    if (ch.open || ch.falling || ch.locked) continue;
    const d = Math.hypot(ch.x - b.pos.x, ch.z - b.pos.z) - (ch.tier >= 5 ? 120 : ch.tier * 12);
    if (d < bd && (!inZone || inZone(ch))) { bd = d; best = ch; }
  }
  return best;
}
function randomLand(cx, cz, r) {
  for (let i = 0; i < 14; i++) { const a = rand(0, 6.28), rr = Math.sqrt(Math.random()) * r, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr; if (terrainH(x, z) > 1.2) return { x, z }; }
  return { x: cx, z: cz };
}

/* --- Battle Royale de luz --- */
function thinkBR(b) {
  const ai = b.ai, P = b.pers;
  grabNear(b);
  const dC = Math.hypot(b.pos.x - storm.cx, b.pos.z - storm.cz), dN = Math.hypot(b.pos.x - storm.nx, b.pos.z - storm.nz);
  const outside = dC > storm.r - 4 || (dN > storm.nr * 0.9 + 2 && (storm.mode === 'shrink' || storm.t < 22));
  if (outside) {
    const a = Math.atan2(b.pos.z - storm.nz, b.pos.x - storm.nx), rr = storm.nr * 0.45;
    goalTo(ai, storm.nx + Math.cos(a) * rr, storm.nz + Math.sin(a) * rr, undefined, 'move', null, 6); ai.chase = null; ai.sprint = true;
    if (dC > storm.r && b.luz < 35) botUse(b, 'escudo');
    if (dC > storm.r + 20) botUse(b, 'turbo') || botUse(b, 'alas') || botUse(b, 'jetpack');
    return;
  }
  if (ai.flee && time < ai.flee.until && ai.flee.from.alive) {
    const f = ai.flee.from, dx = b.pos.x - f.pos.x, dz = b.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1;
    goalTo(ai, b.pos.x + (dx / d) * 25, b.pos.z + (dz / d) * 25, undefined, 'move', null, 3); ai.chase = null; ai.sprint = true;
    if (d < 6 && Math.random() < 0.25) botUse(b, 'capa') || botUse(b, 'turbo') || botUse(b, 'senuelo');
    return;
  }
  if (ai.chase && (!ai.chase.alive || !canTag(b, ai.chase) || time > ai.chaseUntil || dist2(b, ai.chase) > 30)) ai.chase = null;
  if (!ai.chase && b.luz > 25 && Math.random() < P.tag * 0.35) {
    let best = null, bd = 15;
    for (const o of everyone) { if (!canTag(b, o) || o.capaT > 0) continue; const d = dist2(b, o); if (d < bd && Math.abs(o.pos.y - b.pos.y) < 4) { bd = d; best = o; } }
    if (best && los(b, best)) { ai.chase = best; ai.chaseUntil = time + rand(4, 8); }
  }
  if (ai.chase) { ai.sprint = true; if (dist2(b, ai.chase) > 8 && Math.random() < 0.12) botUse(b, 'turbo'); return; }
  if (ai.goalType === 'orb' && ai.goalRef && !ai.goalRef.alive) ai.goal = null;
  if (ai.goalType === 'chest' && ai.goalRef && ai.goalRef.open) ai.goal = null;
  if (!ai.goal || time > ai.goalExp || ai.arrived) {
    ai.goal = null;
    const o = b.luz < 120 ? orbF.nearest(b.pos.x, b.pos.z, 40) : null;
    const inZone = (q) => Math.hypot(q.x - storm.nx, q.z - storm.nz) < storm.nr + 15;
    if (o && inZone(o)) goalTo(ai, o.x, o.z, o.y, 'orb', o, 9);
    else {
      const ch = b.inv.filter(Boolean).length < 4 ? nearestChest(b, 90, inZone) : null;
      if (ch) goalTo(ai, ch.x, ch.z, ch.y, 'chest', ch, 25);
      else { const q = randomLand(storm.nx, storm.nz, Math.max(8, storm.nr * 0.8)); goalTo(ai, q.x, q.z, undefined, 'move', null, rand(10, 18)); }
    }
  }
  ai.sprint = ai.goalType !== 'move' || Math.random() < 0.5;
}

/* --- Escondite --- */
function pickHideSpot(b, threat) {
  const pool = Math.random() < 0.55 ? hideSpots : bushSpots;
  let best = null, bs = -1e9;
  for (let i = 0; i < 26; i++) {
    const q = (Math.random() < 0.8 ? pool : bushSpots)[Math.floor(Math.random() * (Math.random() < 0.8 ? pool : bushSpots).length)];
    if (!q || (q.taker && q.taker !== b && q.taker.alive && q.taker.role === 'hider')) continue;
    const d = Math.hypot(q.x - b.pos.x, q.z - b.pos.z);
    if (hs.phase === 'hide' ? d > 260 : d > 90 || d < 8) continue;
    let s = rand(0, 30) - d * 0.05 + (q.kind === 'casa' || q.kind === 'local' || q.kind === 'depósito' ? 12 : 0);
    if (hs.phase === 'hide') s += Math.min(60, Math.hypot(q.x - hs.sx, q.z - hs.sz)) * 0.4;
    if (threat) { const dt2 = Math.hypot(q.x - threat.pos.x, q.z - threat.pos.z); if (dt2 < 25) continue; s += dt2 * 0.5; const ax = q.x - b.pos.x, az = q.z - b.pos.z, tx = threat.pos.x - b.pos.x, tz = threat.pos.z - b.pos.z; if (ax * tx + az * tz > 0) s -= 40; }
    if (s > bs) { bs = s; best = q; }
  }
  if (best) { if (b.ai.spot && b.ai.spot.taker === b) b.ai.spot.taker = null; best.taker = b; }
  return best;
}
function seesHider(s, t, d) {
  let R = 18;
  if (t.capaT > 0) R = 3;
  else if (t.disg && t.stillT > 0.5) R = 2.2;
  else if (inBush(t)) R = t.stillT > 0.6 ? 3.4 : 8;
  if (t.state === 'glide' || t.fly) R = 45;
  if (d > R) return false;
  if (d > 3.5) { const dx = t.pos.x - s.pos.x, dz = t.pos.z - s.pos.z; if ((dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / d < -0.3) return d < 9 && Math.hypot(t.vel.x, t.vel.z) > 8.5; }
  return los(s, t);
}
function thinkHider(b) {
  const ai = b.ai;
  grabNear(b);
  if (hs.phase === 'seek') {
    let thr = null, td = 18;
    for (const s of everyone) { if (!s.alive || s.role !== 'seeker' || s.frozenT > 0 || s === b || s.decoy) continue; const d = dist2(b, s); if (d < td && Math.abs(s.pos.y - b.pos.y) < 5) { td = d; thr = s; } }
    const chased = thr && thr.ai && thr.ai.chase === b;
    if (thr && (chased || (td < 10 && los(b, thr)))) {
      if (time > ai.fleeing) {
        ai.fleeing = time + 4;
        const sp = pickHideSpot(b, thr); ai.spot = sp; ai.hold = false;
        if (sp) goalTo(ai, sp.x, sp.z, sp.y, 'spot', sp, 30);
        endDisguise(b);
        if (!botUse(b, 'capa') && !botUse(b, 'senuelo')) botUse(b, 'turbo');
        if (td < 4) botUse(b, 'escudo') || botUse(b, 'impulso');
      }
      ai.sprint = true; ai.hold = false; return;
    }
  }
  if (!ai.spot) { const sp = pickHideSpot(b, null); ai.spot = sp; if (sp) goalTo(ai, sp.x, sp.z, sp.y, 'spot', sp, 60); }
  if (!ai.spot) return;
  const d = Math.hypot(ai.spot.x - b.pos.x, ai.spot.z - b.pos.z);
  if (d < 1.1 && Math.abs(ai.spot.y - b.pos.y) < 1.6) {
    ai.hold = true; ai.goal = null;
    if (!b.disg && hasG(b, 'disfraz') && ai.spot.kind !== 'arbusto' && Math.random() < 0.4) botUse(b, 'disfraz');
    if (hs.phase === 'seek' && Math.random() < 0.008 * (1 + b.pers.greed) && !everyone.some((s) => s.alive && s.role === 'seeker' && dist2(s, b) < 32)) whistle(b);
  } else {
    ai.hold = false;
    if (!ai.goal) goalTo(ai, ai.spot.x, ai.spot.z, ai.spot.y, 'spot', ai.spot, 40);
    ai.sprint = hs.phase === 'hide' || d > 16;
    if (time > ai.goalExp) { if (ai.spot.taker === b) ai.spot.taker = null; ai.spot = null; ai.goal = null; }
  }
}
function thinkSeeker(b) {
  const ai = b.ai;
  if (hs.phase !== 'seek') return;
  if (ai.chase && (!ai.chase.alive || (ai.chase.role !== 'hider' && !ai.chase.decoy))) ai.chase = null;
  let best = null, bd = 1e9;
  for (const t of everyone) {
    if (!t.alive || t === b || (t.role !== 'hider' || (t.isClone && !t.decoy))) continue;
    if (t.decoy && time - ai.fooled < 2) continue;
    const d = dist2(b, t); if (d > 46 || Math.abs(t.pos.y - b.pos.y) > 9) continue;
    if (!seesHider(b, t, d)) continue;
    if (d < bd) { bd = d; best = t; }
  }
  if (best) { ai.chase = best; ai.lastSeen = time; ai.seenPos = best.pos.clone(); ai.sprint = true; ai.hold = false; if (bd > 9 && Math.random() < 0.25) botUse(b, 'turbo'); return; }
  if (ai.chase && time - ai.lastSeen > 1.4) { ai.chase = null; if (ai.seenPos) goalTo(ai, ai.seenPos.x, ai.seenPos.z, ai.seenPos.y, 'search', null, 7); }
  if (ai.chase) return;
  if (hasG(b, 'radar') && b.radarT <= 0 && Math.random() < 0.04) botUse(b, 'radar');
  if (b.radarT > 0) {
    let n = null, nd = 70;
    for (const t of everyone) { if (!t.alive || t.role !== 'hider' || t.isClone) continue; const d = dist2(b, t); if (d < nd) { nd = d; n = t; } }
    if (n) { goalTo(ai, n.pos.x, n.pos.z, n.pos.y, 'search', null, 4); ai.sprint = true; return; }
  }
  if (ai.arrived && ai.lookT <= 0 && ai.goalType !== 'look') { ai.lookT = rand(0.6, 1.6); ai.goalType = 'look'; }
  if (ai.lookT > 0) { ai.lookT -= 0.27; b.yaw += rand(-0.9, 0.9); ai.goal = null; if (ai.lookT > 0) return; }
  if (!ai.goal || time > ai.goalExp || ai.arrived) {
    const pool = Math.random() < 0.6 ? hideSpots : bushSpots;
    let q = null;
    for (let i = 0; i < 12; i++) { const c = pool[Math.floor(Math.random() * pool.length)]; if (!c) continue; const d = Math.hypot(c.x - b.pos.x, c.z - b.pos.z); if (d < 75 && d > 6 && (!q || Math.random() < 0.5)) q = c; }
    if (!q) q = { ...randomLand(rand(-150, 150), rand(-150, 150), 40), y: CY };
    goalTo(ai, q.x, q.z, q.y, 'patrol', q, 25); ai.sprint = Math.random() < 0.35;
  }
}

/* --- Carrera --- */
function thinkRace(b) {
  const ai = b.ai;
  if (b.finishT) { if (!ai.goal || ai.arrived) { const q = randomLand(race.rings[0].x, race.rings[0].z, 25); goalTo(ai, q.x, q.z, undefined, 'move', null, 20); } ai.sprint = false; return; }
  const ring = race.rings[b.ring]; if (!ring) return;
  if (race.phase !== 'count' && time - Math.max(b.ringT || 0, race.t0 || 0) > 16) { backToTrack(b); return; }
  goalTo(ai, ring.x, ring.z, ring.y - 2.5, 'ring', ring, 40); ai.sprint = true;
  if (b.turboT <= 0 && hasG(b, 'turbo') && Math.random() < 0.18) botUse(b, 'turbo');
  if (!b.fly && Math.random() < 0.04) botUse(b, 'alas') || botUse(b, 'jetpack');
  if (ai.stuckCount > 1) botUse(b, 'impulso') || botUse(b, 'garfio');
  ai.flyUp = !!b.fly && ring.y + 1 > b.pos.y;
}

/* --- Caza del tesoro --- */
function thinkTreasure(b) {
  const ai = b.ai, T = tesoro;
  grabNear(b);
  if (T.clues && !T.dug && T.hunters.has(b) && time > 45) {
    const q = b.clue < 3 ? T.clues[b.clue] : T.X;
    goalTo(ai, q.x, q.z, q.y, 'pista', q, 15); ai.sprint = true;
    if (b.clue >= 3 && Math.hypot(q.x - b.pos.x, q.z - b.pos.z) < 2.2) digTreasure(b);
    return;
  }
  const gr = T.gran;
  if (gr && gr.alive && Math.hypot(gr.x - b.pos.x, gr.z - b.pos.z) < 280 * b.pers.greed) {
    goalTo(ai, gr.x, gr.z, gr.y, 'gran', gr, 10); ai.sprint = true;
    if (b.turboT <= 0 && Math.random() < 0.2) botUse(b, 'turbo');
    return;
  }
  if (ai.goalType === 'coin' && ai.goalRef && !ai.goalRef.alive) ai.goal = null;
  if (ai.goalType === 'chest' && ai.goalRef && ai.goalRef.open) ai.goal = null;
  if (!ai.goal || time > ai.goalExp || ai.arrived) {
    ai.goal = null;
    const c = coinF.nearest(b.pos.x, b.pos.z, 42);
    if (c) goalTo(ai, c.x, c.z, c.y, 'coin', c, 9);
    else {
      const ch = nearestChest(b, 140);
      if (ch) goalTo(ai, ch.x, ch.z, ch.y, 'chest', ch, 30);
      else { const P = pick(POIS); const q = randomLand(P.x, P.z, P.r); goalTo(ai, q.x, q.z, undefined, 'move', null, 30); }
    }
  }
  ai.sprint = true;
}

/* --- El piso es lava --- */
function thinkLava(b) {
  const ai = b.ai, L = lava;
  grabNear(b);
  const margin = b.pos.y - lavaY;
  if (L.on && rafts.length && !b.fly) {
    const R = b.raft;
    if (R && R.float && R.life > 6 && b.escT <= 0) { ai.hold = true; ai.goal = null; ai.building = false; ai.climb = null; return; }
    if (margin < 4 || (R && R.life <= 6)) {
      let best = null, bd = 4.5;
      for (const Q of rafts) { if (Q === R || Q.fall || Q.life < 14 || Q.top < lavaY + 0.2 || Q.top > b.pos.y + 0.7) continue; const d = Math.hypot(Q.x - b.pos.x, Q.z - b.pos.z) - Q.r; if (d < bd) { bd = d; best = Q; } }
      if (best) { goalTo(ai, best.x, best.z, best.top, 'raft', best, 3); ai.hold = false; ai.sprint = true; b.wantJump = bd > 0.3 && bd < 3.2; return; }
    }
  }
  if (L.on && margin < 1.6 && !b.fly && b.escT <= 0) { botUse(b, 'escudo') || botUse(b, 'jetpack') || botUse(b, 'alas') || botUse(b, 'impulso'); }
  if (b.fly) ai.flyUp = margin < 10;
  if (b.escT > 0 && margin < 2 && ai.spot) { ai.hold = false; goalTo(ai, ai.spot.x, ai.spot.z, ai.spot.y, 'high', ai.spot, 20); ai.sprint = true; }
  if (!ai.spot || ai.spot.y < lavaY + 4) {
    let best = null, bs = -1e9;
    for (const q of L.highs) { if (q.y < lavaY + 5) continue; const d = Math.hypot(q.x - b.pos.x, q.z - b.pos.z); const s = q.y * 1.2 - d * 0.045 + rand(0, 6); if (s > bs) { bs = s; best = q; } }
    if (best) { ai.spot = best; ai.hold = false; ai.building = false; goalTo(ai, best.x + rand(-4, 4), best.z + rand(-4, 4), best.y, 'high', best, 70); ai.sprint = true; }
  }
  if (!ai.spot) return;
  const d = Math.hypot(ai.spot.x - b.pos.x, ai.spot.z - b.pos.z);
  if (d < 6 || ai.building) {
    ai.hold = !ai.climb; ai.goal = null;
    if (L.on && margin < 3 + b.pers.build * 2.5 && b.onGround && !ai.climb && time > ai.buildT) {
      ai.buildT = time + 0.9;
      if (!ai.building) b.yaw = Math.round(b.yaw / (Math.PI / 2)) * (Math.PI / 2);
      const sx = Math.sin(b.yaw), sz = Math.cos(b.yaw), fx = Math.abs(sx) > Math.abs(sz) ? Math.sign(sx) : 0, fz = fx ? 0 : Math.sign(sz) || 1;
      const cx = Math.floor(b.pos.x / G) + fx, cz = Math.floor(b.pos.z / G) + fz;
      if (placeBuild(b, 'ramp')) { ai.building = true; ai.climb = { x: cx * G + G / 2 + fx * 1.3, z: cz * G + G / 2 + fz * 1.3, t: 2.5 }; }
      else if (b.mats.wood + b.mats.stone + b.mats.metal < 10) botUse(b, 'jetpack') || botUse(b, 'alas');
    }
  } else { ai.hold = false; if (!ai.goal) goalTo(ai, ai.spot.x, ai.spot.z, ai.spot.y, 'high', ai.spot, 40); ai.sprint = true; }
}

/* --- tu Eco y los señuelos --- */
function thinkHelper(b) {
  const ai = b.ai, o = b.owner;
  if (ai.job === 'decoy') {
    if (!ai.goal || ai.arrived || time > ai.goalExp) { const a = b.yaw + rand(-0.9, 0.9), r = 30; goalTo(ai, b.pos.x + Math.sin(a) * r, b.pos.z + Math.cos(a) * r, undefined, 'move', null, 5); }
    ai.sprint = true; return;
  }
  if (ai.job === 'hunt') { thinkSeeker(b); return; }
  const f = (mode === 'br' && o.luz < LUZ_CAP ? orbF.nearest(b.pos.x, b.pos.z, 30) : null) || coinF.nearest(b.pos.x, b.pos.z, 34);
  if (f) { goalTo(ai, f.x, f.z, f.y, 'pick', f, 5); ai.sprint = true; return; }
  if (dist2(b, o) > 6) { goalTo(ai, o.pos.x, o.pos.z, o.pos.y, 'move', null, 2); ai.sprint = true; } else ai.goal = null;
}
function think(b) {
  if (b.isClone) return thinkHelper(b);
  if (mode === 'br') thinkBR(b);
  else if (mode === 'esc') { if (b.role === 'seeker') thinkSeeker(b); else thinkHider(b); }
  else if (mode === 'carrera') thinkRace(b);
  else if (mode === 'tesoro') thinkTreasure(b);
  else if (mode === 'lava') thinkLava(b);
}
function botUpdate(b, dt) {
  const ai = b.ai;
  if (b.state === 'blimp') { if (blimp && blimp.active && blimp.t >= ai.jumpAt) jumpOut(b); return; }
  if (b.state === 'fall' || b.state === 'glide') {
    const tg = ai.drop || ai.goal || { x: b.pos.x, z: b.pos.z };
    const dx = tg.x - b.pos.x, dz = tg.z - b.pos.z, d = Math.hypot(dx, dz), sp = b.state === 'fall' ? 22 : 12;
    if (d > 1) { const v = Math.min(sp, d * 2); b.vel.x = (dx / d) * v; b.vel.z = (dz / d) * v; b.yaw = Math.atan2(dx, dz); } else { b.vel.x = b.vel.z = 0; }
    return;
  }
  if (b.isClone) {
    b.life -= dt;
    if (b.life <= 0) {
      if (b.decoy) popDecoy(b, null);
      else { b.alive = false; b.deathT = time; GX.fx.sparks(b.pos.clone().add(V3(0, 1, 0)), 30, 0x46f2e2, 4, 0.1, 2, 0.7); feed('Tu Eco volvió a la ranura', true); }
      return;
    }
  }
  if (b.frozenT > 0 || seekerBlind(b) || (race && race.phase === 'count')) { b.vel.x = 0; b.vel.z = 0; return; }
  ai.think -= dt;
  if (ai.think <= 0) { ai.think = rand(0.22, 0.34); think(b); }
  let wx = 0, wz = 0, sprint = false;
  const C = ai.chase && ai.chase.alive ? ai.chase : null;
  if (ai.climb) {
    const dx = ai.climb.x - b.pos.x, dz = ai.climb.z - b.pos.z, d = Math.hypot(dx, dz);
    ai.climb.t -= dt;
    if (d < 0.35 || ai.climb.t <= 0) ai.climb = null;
    else { wx = (dx / d) * 0.45; wz = (dz / d) * 0.45; }
  } else if (!ai.hold && (C || ai.goal)) {
    const gx = C ? C.pos.x : ai.goal.x, gz = C ? C.pos.z : ai.goal.z, gy = C ? C.pos.y : ai.goal.y ?? groundHeight(gx, gz, b.pos.y + 2);
    const wp = navPoint(b, gx, gy, gz);
    const tx = wp ? wp.x : gx, tz = wp ? wp.z : gz, dx = tx - b.pos.x, dz = tz - b.pos.z, d = Math.hypot(dx, dz) || 0.01;
    const dg = Math.hypot(gx - b.pos.x, gz - b.pos.z);
    if (!wp && !C && dg < 1.0) { ai.arrived = true; if (ai.goalType === 'move' || ai.goalType === 'pick') ai.goal = null; }
    else { wx = dx / d; wz = dz / d; sprint = ai.sprint || dg > 14; b.yaw += angDiff(b.yaw, Math.atan2(dx, dz)) * Math.min(1, 9 * dt); }
    if (C && MODES[mode].tag && dg < TAG_R && b.tagCd <= 0) { b.yaw = Math.atan2(gx - b.pos.x, gz - b.pos.z); tryTag(b); }
  }
  ai.stuckT += dt;
  if (ai.stuckT > 0.8) {
    const moved = Math.hypot(b.pos.x - ai.lx, b.pos.z - ai.lz);
    if (moved < 1 && Math.hypot(wx, wz) > 0.4 && !ai.climb) { b.wantJump = true; ai.stuckCount++; ai.dodge = Math.min(2.6, 0.8 + 0.45 * (ai.stuckCount - 1)); if (ai.stuckCount < 2 || !ai.dodgeDir) ai.dodgeDir = Math.random() < 0.5 ? 1 : -1; else if (ai.stuckCount === 4) ai.dodgeDir = -ai.dodgeDir; if (ai.stuckCount > 5) { ai.goalExp = 0; ai.stuckCount = 0; if (ai.spot && ai.goalType !== 'high') { if (ai.spot.taker === b) ai.spot.taker = null; ai.spot = null; } } }
    else ai.stuckCount = 0;
    ai.lx = b.pos.x; ai.lz = b.pos.z; ai.stuckT = 0;
  }
  if (ai.dodge > 0) { ai.dodge -= dt; const t = wx; wx = -wz * ai.dodgeDir; wz = t * ai.dodgeDir; }
  const wl = Math.hypot(wx, wz);
  let sp = speedOf(b, sprint);
  if (b.fly) { b.flyUp = ai.flyUp; sp = b.fly.kind === 'alas' ? 15 : 11; }
  if (wl > 0.01) { const k = Math.min(1, wl); b.vel.x = (wx / wl) * sp * k; b.vel.z = (wz / wl) * sp * k; } else { b.vel.x = 0; b.vel.z = 0; }
  if (b.wantJump && b.onGround && !b.disg) b.vel.y = 9.2;
  b.wantJump = false;
}


/* ---------- animación ---------- */
function animChar(c, dt) {
  const H = c.h;
  H.root.position.copy(c.pos); H.root.rotation.y = c.yaw;
  const sp = Math.hypot(c.vel.x, c.vel.z);
  if (c.onGround && sp > 0.5) c.phase += dt * sp * 1.25;
  const it = held(c), ground = c.state === 'ground';
  const showTool = MODES[mode].build && c.sel === -1 && !c.isClone && (c.swingT > 0 || c.isPlayer);
  GX.setHeld(H, c.disg ? null : it, showTool && ground);
  let dead = 0;
  if (!c.alive) {
    dead = Math.min(1, (time - c.deathT) / 0.6);
    H.root.scale.setScalar(Math.max(0.01, 1 - dead)); if (dead >= 1) H.root.visible = false;
  }
  const camD = camera.position.distanceTo(c.pos), near = H.root.visible && camD < 75;
  if (H.blob) {
    let dh = 0;
    if (!c.onGround && c.alive && camD < 70) dh = Math.max(0, c.pos.y - groundHeight(c.pos.x, c.pos.z, c.pos.y));
    const k = clamp(1 - dh / 7, 0, 1);
    H.blob.position.y = 0.035 - dh; H.blob.scale.setScalar(0.45 + 0.55 * k);
    H.blob.visible = k > 0.05 && camD < 70 && !c.swimming && !c.disg && c.capaT <= 0 && c.state !== 'blimp' && !(c.isClone && !c.decoy);
  }
  if (c.fly && ground && !c.onGround) { /* volando: piernas quietas */ }
  GX.poseHumanoid(H, {
    dt, near, dist: camD, swim: !!c.swimming, phase: c.phase, speed: c.onGround ? sp : c.fly ? 0 : 0, t: time + c.id, idle: sp < 0.5, state: c.state, dead: 0,
    armed: false, aim: c.isPlayer ? pitch * 0.3 : 0, reload: 0, recoil: 0, using: false, tool: true,
    swing: c.swingT > 0 ? Math.sin((1 - c.swingT / (c.swingDur || 0.42)) * Math.PI) : 0, emote: c.emote,
  });
}

/* ---------- cámara ---------- */
let camShake = 0, lobbyT = 0;
function updateCamera(dt) {
  if (state === 'menu') {
    lobbyT += dt;
    if (lobby) {
      const L = lobby, sway = Math.sin(lobbyT * 0.25) * 0.25;
      camPos.set(L.x - L.off + sway, L.y + 1.45, L.z + 4.6);
      camera.position.copy(camPos); camera.lookAt(L.x - L.off + sway * 0.5, L.y + 1.05, L.z - 6);
    } else {
      menuAng += dt * 0.03;
      camPos.set(Math.cos(menuAng) * 560, 135, Math.sin(menuAng) * 560);
      camera.position.copy(camPos); camera.lookAt(Math.cos(menuAng + 2.3) * 70, 8, Math.sin(menuAng + 2.3) * 70);
    }
    camera.getWorldDirection(camFwd);
    if (Math.abs(camera.fov - 50) > 0.05) { camera.fov = 50; camera.updateProjectionMatrix(); }
    return;
  }
  const p = spectating && !player.alive && spectating.alive ? spectating : player;
  camFwd.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const rx = -Math.cos(yaw), rz = Math.sin(yaw);
  let ax, ay, az, dist, sh, up;
  if (p.state === 'blimp') { ax = blimp.pos.x; ay = blimp.pos.y; az = blimp.pos.z; dist = 30; sh = 0; up = 5; }
  else if ((!p.alive && p === player) || state === 'over') { ax = p.pos.x; ay = p.pos.y + 1.2; az = p.pos.z; dist = 8; sh = 0; up = 2; }
  else if (p.state !== 'ground' || p.fly) { ax = p.pos.x; ay = p.pos.y + 1.6; az = p.pos.z; dist = 7.5; sh = 0; up = 1.2; }
  else {
    ax = p.pos.x; ay = p.pos.y + 1.6; az = p.pos.z; dist = p.disg ? 6 : 4.2; sh = 0.85; up = 0.45;
    const k = p.onGround ? clamp(Math.hypot(p.vel.x, p.vel.z) / 7, 0, 1.5) : 0;
    up += Math.sin(p.phase * 2) * 0.035 * k; sh += Math.cos(p.phase) * 0.025 * k;
  }
  camShake = Math.max(0, camShake - dt * 1.6);
  if (camShake > 0) { const q = camShake * camShake; ax += (Math.random() - 0.5) * q * 0.5; ay += (Math.random() - 0.5) * q * 0.5; az += (Math.random() - 0.5) * q * 0.5; }
  camDist = lerp(camDist, dist, Math.min(1, 10 * dt));
  const anchor = V3(ax + rx * sh, ay + up, az + rz * sh);
  let cx = anchor.x - camFwd.x * camDist, cy = anchor.y - camFwd.y * camDist, cz = anchor.z - camFwd.z * camDist;
  if (p.state === 'ground') {
    const dir = V3(cx - anchor.x, cy - anchor.y, cz - anchor.z), len = dir.length();
    dir.divideScalar(len);
    ray.set(anchor, dir); ray.near = 0; ray.far = len;
    const h = ray.intersectObjects(rayList(anchor, dir, len, true), false);
    if (h.length) { const t = Math.max(0.4, h[0].distance - 0.3); cx = anchor.x + dir.x * t; cy = anchor.y + dir.y * t; cz = anchor.z + dir.z * t; }
  }
  const gh = underground(cx, cz, cy) ? -80 : Math.max(terrainH(cx, cz), lavaY) + 0.4; if (cy < gh) cy = gh;
  camPos.set(cx, cy, cz);
  camera.position.copy(camPos);
  camera.lookAt(camPos.x + camFwd.x, camPos.y + camFwd.y, camPos.z + camFwd.z);
  const fov = p.turboT > 0 && p.onGround ? 80 : 72;
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, 8 * dt)); camera.updateProjectionMatrix(); }
}


/* ---------- HUD ---------- */
const slotsEl = $('slots'), feedEl = $('feed'), promptEl = $('prompt'), bannerEl = $('banner');
let feedItems = [], bannerTimer = 0, hurtFlash = 0, lastPrompt = '', lastVitals = '', lastBoard = '', lastClue = '';
function banner(txt, sec = 2.5, cls = '', small = '') {
  bannerEl.className = 'show ' + cls;
  bannerEl.innerHTML = esc(txt) + (small ? `<small>${esc(small)}</small>` : '');
  bannerTimer = sec;
}
function feed(html, me = false, raw = false) {
  feedItems.push({ html: raw ? html : esc(html), me, t: time });
  if (feedItems.length > 6) feedItems.shift();
  renderFeed();
}
function renderFeed() { feedEl.innerHTML = feedItems.map((f) => `<div class="${f.me ? 'me' : ''}">${f.html}</div>`).join(''); }
let ICONS = {};
const iconKey = (it) => (!it ? 'p' : 'g:' + it.type);
const ico = (k) => (ICONS[k] ? `<img class="ico" src="${ICONS[k]}" alt="">` : '');
function renderSlots() {
  if (!player) return;
  const p = player;
  const cell = (i, sel, it, key) => {
    if (!it) return `<div class="slot ${sel ? 'sel' : ''}"><span class="k">${key}</span></div>`;
    const r = RAR[it.rar], g = GADGETS[it.type];
    return `<div class="slot ${sel ? 'sel' : ''} r${it.rar}${it.active ? ' on' : ''}" style="border-color:${sel ? '#fff' : r.c};background:radial-gradient(ellipse at 50% 38%,${r.c}66,transparent 70%),linear-gradient(160deg,${r.c}44,rgba(10,16,30,.78) 72%)">${ico(iconKey(it))}<span class="k">${key}</span><span class="a">${it.active ? 'activo' : 'x' + it.uses}</span><span class="n">${esc(g.s)}</span><span class="r">${esc(r.n)}</span></div>`;
  };
  const hand = MODES[mode].build ? ['Herramienta', 'clic: juntar'] : mode === 'esc' ? ['Mano', p.role === 'seeker' ? 'clic: atrapar' : 'escondete'] : mode === 'br' ? ['Mano', 'clic: robar luz'] : ['Mano', ''];
  if (mode === 'br' && MODES.br.build) hand[1] = 'clic: robar luz / juntar';
  let h = `<div class="slot ${p.sel === -1 ? 'sel' : ''}">${MODES[mode].build ? ico('p') : ico('hand')}<span class="k">F</span><span class="n">${hand[0]}</span><span class="r">${hand[1]}</span></div>`;
  for (let i = 0; i < 5; i++) h += cell(i, p.sel === i, p.inv[i], i + 1);
  const live = clones.find((c) => c.alive);
  h += `<div class="slot ecos ${ecoE >= 100 && !live ? 'ready' : ''}"><i style="height:${live ? 100 : ecoE}%"></i>${ico('eco')}<span class="k">G</span><span class="a">${live ? Math.ceil(live.life) + 's' : Math.floor(ecoE) + '%'}</span><span class="n">ECO</span><span class="r">${live ? 'en juego' : ecoE >= 100 ? 'lista' : 'cargando'}</span></div>`;
  slotsEl.innerHTML = h;
}
function renderMats() {
  if (!player) return;
  $('matList').innerHTML = MATS.map((m, i) => `<div class="mat ${player.buildMat === i ? 'on' : ''}"><span>${m.n}</span><span>${player.mats[m.k]}</span></div>`).join('');
}
const dnLayer = $('dmg'), dnPool = [];
function dmgNumber(pos, text, cls) {
  let o = dnPool.find((d) => !d.on);
  if (!o) { if (dnPool.length > 40) return; const el = document.createElement('div'); el.className = 'dn'; dnLayer.appendChild(el); o = { el, on: false, p: V3() }; dnPool.push(o); }
  o.on = true; o.t = 0; o.p.copy(pos); o.vx = rand(-0.7, 0.7);
  o.el.className = 'dn ' + (cls || ''); o.el.textContent = text; o.el.style.display = 'block';
}
function updateDmgNumbers(dt) {
  for (const o of dnPool) {
    if (!o.on) continue;
    o.t += dt; o.p.y += dt * 1.3; o.p.x += o.vx * dt;
    const v = tmpA.copy(o.p).project(camera);
    if (o.t > 0.95 || v.z > 1) { o.on = false; o.el.style.display = 'none'; continue; }
    const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
    o.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${o.t < 0.1 ? 1.4 - o.t * 4 : 1})`;
    o.el.style.opacity = String(1 - Math.max(0, (o.t - 0.55) / 0.4));
  }
}
/* tabla de posiciones (carrera y tesoro) */
function standings() {
  const list = everyone.filter((c) => real(c));
  if (mode === 'carrera') list.sort((a, b) => (a.finishT && b.finishT ? a.finishT - b.finishT : a.finishT ? -1 : b.finishT ? 1 : b.ring - a.ring || ringDist(a) - ringDist(b)));
  else if (mode === 'tesoro') list.sort((a, b) => b.score - a.score);
  else if (mode === 'esc') list.sort((a, b) => b.score - a.score);
  return list;
}
function placeOf(c) { return standings().indexOf(c) + 1; }
function updateHUD(dt) {
  const p = player;
  if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) bannerEl.classList.remove('show'); }
  hurtFlash = Math.max(0, hurtFlash - dt * 1.4);
  $('vig').style.opacity = hurtFlash.toFixed(2);
  const outside = mode === 'br' && storm && p.alive && p.state === 'ground' && Math.hypot(p.pos.x - storm.cx, p.pos.z - storm.cz) > storm.r;
  $('stormTint').style.opacity = outside ? 1 : 0;
  const lavaNear = mode === 'lava' && lava && lava.on && p.alive && p.pos.y - lavaY < 3;
  $('lavaTint').style.opacity = lavaNear ? clamp(1 - (p.pos.y - lavaY) / 3, 0.2, 1).toFixed(2) : 0;
  /* vitales */
  let v = '';
  if (mode === 'br') v = `luz|${Math.ceil(p.luz)}`;
  else if (mode === 'esc') v = `rol|${p.role}`;
  else if (mode === 'lava') v = `lava|${p.alive ? Math.max(0, p.pos.y - lavaY).toFixed(0) : '-'}`;
  else if (mode === 'tesoro') v = `oro|${p.score}`;
  else v = `aro|${p.ring}|${race ? race.rings.length : 0}|${p.finishT ? 1 : 0}`;
  if (v !== lastVitals) {
    lastVitals = v;
    const el = $('vitals');
    if (mode === 'br') el.innerHTML = `<div class="vlab">LUZ</div><div class="vrow"><b>${Math.max(0, Math.ceil(p.luz))}</b><div class="vbar lz"><i style="width:${clamp(p.luz, 0, LUZ_CAP) / LUZ_CAP * 100}%"></i><span class="cap" style="left:${MAX_LUZ / LUZ_CAP * 100}%"></span></div></div>`;
    else if (mode === 'esc') el.innerHTML = `<div class="role ${p.role}">${p.role === 'seeker' ? 'BUSCADOR' : 'ESCONDIDO'}</div><div class="vsub">${p.role === 'seeker' ? 'Tocá a los escondidos con clic · los silbidos se ven en el mapa' : 'Que no te encuentren · <kbd>H</kbd> silbar (+15 monedas)'}</div>`;
    else if (mode === 'lava') el.innerHTML = `<div class="vlab">ALTURA SOBRE LA LAVA</div><div class="big">${p.alive ? Math.max(0, p.pos.y - lavaY).toFixed(0) + ' m' : '—'}</div>`;
    else if (mode === 'tesoro') el.innerHTML = `<div class="vlab">TUS MONEDAS</div><div class="big gold">${p.score}</div>`;
    else el.innerHTML = `<div class="vlab">AROS</div><div class="big">${p.finishT ? '¡Llegaste!' : `${p.ring} / ${race.rings.length}`}</div>`;
  }
  /* aviso de interacción */
  let pr = '';
  if (p.alive) {
    if (p.state === 'blimp') pr = '<kbd>Espacio</kbd> Saltar del dirigible';
    else if (p.state === 'ground') {
      const f = findInteract(p), t = MODES[mode].tag ? tagTarget(p) : null;
      if (mode === 'tesoro' && tesoro && tesoro.X && !tesoro.dug && p.clue >= 3 && Math.hypot(tesoro.X.x - p.pos.x, tesoro.X.z - p.pos.z) < 2.8) pr = '<kbd>E</kbd> Cavar en la X';
      else if (t && p.sel === -1) pr = mode === 'esc' ? `<kbd>Clic</kbd> Atrapar a ${esc(t.name)}` : `<kbd>Clic</kbd> Robarle luz a ${esc(t.name)}`;
      else if (f && f.ch) pr = f.ch.kind === 'supply' ? '<kbd>E</kbd> Abrir suministro' : `<kbd>E</kbd> Abrir cofre <span style="color:${CHEST_T[f.ch.tier].c}">${CHEST_T[f.ch.tier].n}</span>`;
      else if (f && f.L) {
        const it = f.L.item, r = RAR[it.rar], full = !p.inv.includes(null) && !p.inv.some((x) => x && x.type === it.type);
        pr = `<kbd>E</kbd> ${full ? 'Cambiar por' : 'Tomar'} ${rarSpan(it.rar, esc(itemName(it)))} <small>${esc(r.n)}</small><i class="wd">${esc(GADGETS[it.type].d)}</i>`;
      }
    }
  } else if (state === 'playing') pr = '<kbd>Espacio</kbd> Mirar a otro jugador';
  if (pr !== lastPrompt) { promptEl.innerHTML = pr; lastPrompt = pr; }
  const clueTxt = mode === 'tesoro' && tesoro && tesoro.texts ? (tesoro.dug ? (tesoro.digger === p ? '¡El tesoro del mapa es tuyo!' : `El tesoro del mapa lo desenterró ${tesoro.digger.name}`) : tesoro.texts[Math.min(3, p.clue || 0)]) : '';
  if (clueTxt !== lastClue) { lastClue = clueTxt; $('clue').textContent = clueTxt; $('clue').hidden = !clueTxt; }
  /* objetos activos */
  const act = [];
  if (p.turboT > 0) act.push(['Turbo', p.turboT]); if (p.capaT > 0) act.push(['Capa', p.capaT]); if (p.escT > 0) act.push(['Burbuja', p.escT]);
  if (p.radarT > 0) act.push(['Radar', p.radarT]); if (p.fly) act.push([GADGETS[p.fly.kind].s, p.fly.t]); if (p.protT > 0 && mode === 'br') act.push(['Protegido', p.protT]);
  const prog = $('prog');
  if (act.length && p.alive) { prog.style.display = 'block'; $('progTxt').textContent = act.map((a) => `${a[0]} ${Math.ceil(a[1])}s`).join(' · '); const a0 = act[0]; const dur = a0[0] === 'Turbo' ? 6 : a0[0] === 'Capa' || a0[0] === 'Burbuja' ? 10 : a0[0] === 'Radar' ? 8 : a0[0] === 'Protegido' ? 3 : p.fly ? p.fly.dur : 6; $('progBar').style.width = clamp(a0[1] / dur, 0, 1) * 100 + '%'; }
  else prog.style.display = 'none';
  /* venda del buscador mientras cuenta */
  const blind = seekerBlind(p);
  $('blind').hidden = !blind;
  if (blind) $('blindT').textContent = Math.ceil(hs.t);
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.15;
    let a = '', b2 = '', line = '';
    if (mode === 'br') { a = `Vivos ${aliveCount()}`; b2 = `Robos ${stats.tags}`; line = storm.mode === 'wait' ? `La tormenta se cierra en ${fmtTime(storm.t)}` : storm.mode === 'shrink' ? `La tormenta avanza · ${fmtTime(storm.t)}` : 'Último círculo'; }
    else if (mode === 'esc') { const hid = everyone.filter((c) => c.alive && real(c) && c.role === 'hider').length; a = `Escondidos ${hid}`; b2 = `Buscan ${everyone.filter((c) => real(c) && c.role === 'seeker').length}`; line = hs.phase === 'hide' ? `Los buscadores salen en ${fmtTime(hs.t)}` : `Tiempo para encontrar · ${fmtTime(hs.t)}`; }
    else if (mode === 'carrera') { a = race.phase === 'count' ? 'Largada' : `Puesto ${placeOf(p)}º`; b2 = `${race.finished} llegaron`; line = race.phase === 'count' ? `Largamos en ${Math.ceil(race.t)}` : `Tiempo ${fmtTime(time - race.t0)} · límite ${fmtTime(race.limit - (time - race.t0))}`; }
    else if (mode === 'tesoro') { a = `Puesto ${placeOf(p)}º`; b2 = `${p.score} monedas`; line = `Quedan ${fmtTime(tesoro.t)}${tesoro.gran && tesoro.gran.alive ? ' · ¡Gran Tesoro en el mapa!' : ` · Gran Tesoro en ${fmtTime(tesoro.next)}`}`; }
    else { a = `Vivos ${aliveCount()}`; b2 = `Lava ${Math.max(0, lavaY).toFixed(0)} m`; line = lava.phase === 'count' ? `La lava empieza a subir en ${fmtTime(lava.t)}` : `La lava sube · ${fmtTime(lava.t)} para el final`; }
    $('alive').textContent = a; $('kills').textContent = b2; $('stormTxt').textContent = line;
    $('stormTxt').className = mode === 'br' ? '' : mode === 'lava' ? 'lv' : mode === 'esc' ? 'es' : 'ot';
    if (mode === 'carrera' || mode === 'tesoro' || mode === 'esc') {
      const st = standings().slice(0, 5);
      const html = st.map((c, i) => `<div class="${c.isPlayer ? 'me' : ''}"><b>${i + 1}</b><span>${esc(c.isPlayer ? 'Vos' : c.name)}</span><i>${mode === 'carrera' ? (c.finishT ? fmtTime(c.finishT) : c.ring + ' aros') : mode === 'esc' ? c.score + ' atrap.' : c.score}</i></div>`).join('') + (st.includes(p) ? '' : `<div class="me"><b>${placeOf(p)}</b><span>Vos</span><i>${mode === 'carrera' ? p.ring + ' aros' : p.score}</i></div>`);
      if (html !== lastBoard) { $('board').innerHTML = `<div class="bt">${mode === 'esc' ? 'Mejores buscadores' : 'Posiciones'}</div>` + html; lastBoard = html; }
      $('board').hidden = mode === 'esc' && !everyone.some((c) => c.score > 0);
    } else $('board').hidden = true;
    drawMap();
    renderSlotsEco();
    if (feedItems.length && time - feedItems[0].t > 8) { feedItems.shift(); renderFeed(); }
    $('mats').hidden = !MODES[mode].build;
  }
  $('cross').style.display = p.alive && p.state === 'ground' && !blind ? 'block' : 'none';
}
let lastEcoShown = -1;
function renderSlotsEco() {
  const live = clones.find((c) => c.alive);
  const k = live ? 1000 + Math.ceil(live.life) : Math.floor(ecoE);
  if (k !== lastEcoShown) { lastEcoShown = k; renderSlots(); }
}

/* ---------- minimapa ---------- */
const mapCv = $('map'), mctx = mapCv.getContext('2d'), MW = mapCv.width;
const w2m = (v) => ((v + WORLD / 2) / WORLD) * MW;
const terrainImgs = {};
function terrainImg() {
  if (terrainImgs[WORLD_KIND]) return terrainImgs[WORLD_KIND];
  const N = 190, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const x = cv.getContext('2d'), img = x.createImageData(N, N);
  const CG = [86, 122, 54], CD = [150, 124, 90], CS = [216, 198, 150], CR = [142, 140, 132];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const wx = ((i + 0.5) / N) * WORLD - WORLD / 2, wz = ((j + 0.5) / N) * WORLD - WORLD / 2, h = terrainH(wx, wz), k = (j * N + i) * 4;
    let col;
    if (h < 0.25) { const deep = clamp(-h / 6, 0, 1); col = [lerp(70, 28, deep), lerp(150, 96, deep), lerp(180, 140, deep)]; }
    else { const w = splatAt(wx, wz, h); col = [0, 1, 2].map((q) => CG[q] * w[0] + CD[q] * w[1] + CS[q] * w[2] + CR[q] * w[3]); const sh = 0.85 + clamp(h / 40, 0, 0.3); col = col.map((vv) => vv * sh); }
    img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); terrainImgs[WORLD_KIND] = cv; return cv;
}
const mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = MW;
function drawMapBase() {
  const x = mapBase.getContext('2d');
  x.drawImage(terrainImg(), 0, 0, MW, MW);
  if (WORLD_KIND === 'ciudad') {
    const { N, ST, P, E } = CITY, s = MW / WORLD;
    x.fillStyle = '#5a5d62';
    for (let k = 0; k <= N; k++) { const L = -E + k * P; x.fillRect(w2m(L - ST / 2), w2m(-E - ST / 2), ST * s, (2 * E + ST) * s); x.fillRect(w2m(-E - ST / 2), w2m(L - ST / 2), (2 * E + ST) * s, ST * s); }
  }
  x.fillStyle = WORLD_KIND === 'ciudad' ? 'rgba(200,190,170,.9)' : 'rgba(70,45,35,.6)';
  for (const s of foots) x.fillRect(w2m(s.minX), w2m(s.minZ), ((s.maxX - s.minX) / WORLD) * MW, ((s.maxZ - s.minZ) / WORLD) * MW);
  x.font = `900 ${Math.round(MW / 38)}px Nunito, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const p of POIS) { x.lineWidth = 4; x.strokeStyle = 'rgba(10,20,40,.7)'; x.strokeText(p.n, w2m(p.x), w2m(p.z) - 2); x.fillStyle = '#fff'; x.fillText(p.n, w2m(p.x), w2m(p.z) - 2); }
}
function dot(x, px, pz, r, col, stroke) { x.fillStyle = col; x.beginPath(); x.arc(w2m(px), w2m(pz), r, 0, Math.PI * 2); x.fill(); if (stroke) { x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); } }
function drawMap() {
  const x = mctx;
  x.drawImage(mapBase, 0, 0);
  const sc = MW / WORLD;
  if (mode === 'lava' && lavaY > 0.3) { x.fillStyle = 'rgba(255,90,20,.18)'; x.fillRect(0, 0, MW, MW); }
  if (mode === 'lava') { for (const R of rafts) if (!R.fall && R.float) { x.fillStyle = R.life < 10 ? '#ff7a2a' : '#4a3a34'; x.fillRect(w2m(R.x) - 1.5, w2m(R.z) - 1.5, 3, 3); } for (const D of drops) if (!D.state || D.float) { x.beginPath(); x.arc(w2m(D.x), w2m(D.z), 4, 0, Math.PI * 2); x.fillStyle = D.kind === 'raft' ? '#ffa040' : '#ffe060'; x.fill(); x.strokeStyle = '#000'; x.lineWidth = 1; x.stroke(); } }
  if (mode === 'br' && storm) {
    x.beginPath(); x.rect(0, 0, MW, MW); x.arc(w2m(storm.cx), w2m(storm.cz), Math.max(0, storm.r * sc), 0, Math.PI * 2, true);
    x.fillStyle = 'rgba(130,45,210,.42)'; x.fill('evenodd');
    if (storm.mode !== 'final') { x.beginPath(); x.arc(w2m(storm.nx), w2m(storm.nz), Math.max(0.5, storm.nr * sc), 0, Math.PI * 2); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.stroke(); }
  }
  if (blimp && blimp.active) {
    x.setLineDash([8, 7]); x.beginPath(); x.moveTo(w2m(blimp.p0.x), w2m(blimp.p0.z)); x.lineTo(w2m(blimp.p1.x), w2m(blimp.p1.z)); x.strokeStyle = 'rgba(255,210,63,.95)'; x.lineWidth = 3; x.stroke(); x.setLineDash([]);
    dot(x, blimp.pos.x, blimp.pos.z, 7, '#ffd23f');
  }
  if (mode === 'carrera' && race) {
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 3; x.beginPath();
    race.rings.forEach((r, i) => (i ? x.lineTo(w2m(r.x), w2m(r.z)) : x.moveTo(w2m(r.x), w2m(r.z)))); x.stroke();
    const nx = race.rings[player.ring]; if (nx && !player.finishT) dot(x, nx.x, nx.z, 8, '#ffd23f', '#1b2440');
    dot(x, race.rings[race.rings.length - 1].x, race.rings[race.rings.length - 1].z, 6, '#fff', '#1b2440');
    if (race.ghost) dot(x, race.ghost.H.root.position.x, race.ghost.H.root.position.z, 4.5, '#7ffcf0', '#0a2a28');
  }
  if (mode === 'tesoro' && tesoro && tesoro.hints && !tesoro.dug && player) { const h = tesoro.hints[Math.min(3, player.clue || 0)]; x.setLineDash([6, 5]); x.beginPath(); x.arc(w2m(h.x), w2m(h.z), Math.max(6, h.r * MW / WORLD), 0, Math.PI * 2); x.strokeStyle = '#ffd23f'; x.lineWidth = 3; x.stroke(); x.setLineDash([]); }
  if (mode === 'tesoro' && tesoro && tesoro.gran && tesoro.gran.alive) { const r = 9 + Math.sin(time * 6) * 2; dot(x, tesoro.gran.x, tesoro.gran.z, r, '#ffd23f', '#fff'); }
  x.fillStyle = '#3aa0ff'; x.strokeStyle = '#fff'; x.lineWidth = 2;
  for (const ch of chests) if (ch.kind === 'supply' && !ch.open) { x.fillRect(w2m(ch.x) - 5, w2m(ch.z) - 5, 10, 10); x.strokeRect(w2m(ch.x) - 5, w2m(ch.z) - 5, 10, 10); }
  for (const ch of chests) if (ch.tier >= 5 && !ch.open) { const mx = w2m(ch.x), mz = w2m(ch.z), r = ch.tier === 6 ? 9 : 7; x.save(); x.translate(mx, mz); x.rotate(Math.PI / 4); x.fillStyle = ch.tier === 6 ? `hsl(${(rainbowT * 80) % 360},95%,62%)` : '#ff2b4e'; x.fillRect(-r / 2, -r / 2, r, r); x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(-r / 2, -r / 2, r, r); x.restore(); }
  if (player && player.radarT > 0) for (const c of everyone) { if (!c.alive || c === player || c.isClone && !c.decoy) continue; if (dist2(c, player) > 90) continue; if (mode === 'esc' && player.role === c.role) continue; dot(x, c.pos.x, c.pos.z, 4.5, mode === 'esc' && c.role === 'seeker' ? '#ff7a6a' : '#7dffb0', '#0a1a10'); }
  if (mode === 'esc' && hs) { hs.pings = hs.pings.filter((q) => time - q.t < 4); for (const q of hs.pings) { const k = (time - q.t) / 4; x.beginPath(); x.arc(w2m(q.x), w2m(q.z), 5 + k * 14, 0, Math.PI * 2); x.strokeStyle = `rgba(255,226,138,${1 - k})`; x.lineWidth = 3; x.stroke(); } }
  if (mode === 'esc' && player && player.role === 'seeker') for (const c of everyone) if (c.alive && c.role === 'seeker' && c !== player && real(c)) dot(x, c.pos.x, c.pos.z, 3.5, 'rgba(255,122,106,.85)');
  for (const c of clones) if (c.alive) dot(x, c.pos.x, c.pos.z, 5, '#46f2e2');
  const me = spectating && !player.alive ? spectating : player;
  if (me && me.state !== 'blimp') {
    const px = w2m(me.pos.x), pz = w2m(me.pos.z), a = Math.atan2(Math.cos(me.alive && me.state === 'ground' && me === player ? yaw : me.yaw), Math.sin(me.alive && me.state === 'ground' && me === player ? yaw : me.yaw));
    x.save(); x.translate(px, pz); x.rotate(a);
    x.beginPath(); x.moveTo(11, 0); x.lineTo(-7, 7); x.lineTo(-3, 0); x.lineTo(-7, -7); x.closePath();
    x.fillStyle = '#ffd23f'; x.fill(); x.strokeStyle = '#1b2440'; x.lineWidth = 2; x.stroke(); x.restore();
  }
}


/* ---------- modos: preparación y reglas ---------- */
function placeOnGround(c, x, z) { c.state = 'ground'; c.onGround = true; c.pos.set(x, groundHeight(x, z, terrainH(x, z) + 2), z); c.vel.set(0, 0, 0); c.h.root.visible = true; }
function scatterOrbsCoins(nOrbs, nCoins) {
  for (let i = 0; i < nOrbs; i++) { const q = landPoint(0, false); orbF.add(q.x, terrainH(q.x, q.z), q.z, 12); }
  for (const P of POIS) for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28, r = P.r * 0.55; const x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; if (terrainH(x, z) > 0.6) (mode === 'br' ? orbF : coinF).add(x, groundHeight(x, z, terrainH(x, z) + 1), z, mode === 'br' ? 12 : 1); }
  for (let i = 0; i < nCoins; i++) { const q = landPoint(0, false); coinF.add(q.x, terrainH(q.x, q.z), q.z, 1); }
}
function setupBR() {
  initBlimp(); initStorm(blimp.dur);
  placeSpecials();
  scatterOrbsCoins(620, 200);
  player.mats.wood = 30;
  for (const b of bots) {
    b.mats.wood = b.pers.build > 0.8 ? 150 : 60;
    let tgt = null;
    for (let k = 0; k < 8 && !tgt; k++) {
      let q;
      if (Math.random() < 0.72) { const P = pick(POIS); const a = rand(0, 6.28), r = rand(0, P.r * 0.7); q = { x: P.x + Math.cos(a) * r, z: P.z + Math.sin(a) * r }; }
      else q = landPoint(0, false);
      const t = pathParam(q.x, q.z), px = lerp(blimp.p0.x, blimp.p1.x, t), pz = lerp(blimp.p0.z, blimp.p1.z, t);
      if (Math.hypot(q.x - px, q.z - pz) < 170 || k === 7) tgt = q;
    }
    b.ai.drop = tgt;
    b.ai.jumpAt = clamp(pathParam(tgt.x, tgt.z) * blimp.dur + rand(-1.5, 0.6), 1.2, blimp.dur - 0.2);
  }
  yaw = blimp.yaw; pitch = -0.3; camDist = 30;
  bigMap = true; $('mapbox').classList.add('big');
  banner('Pulsá ESPACIO para saltar del dirigible', 5, '', 'Juntá luz: si te quedás sin luz, quedás afuera');
  feed(`Hay 3 ${rarSpan(6, 'cofres SECRETO')} en la isla · traen avatares exclusivos`, true, true);
}
function setupEsc() {
  const sx = 0, sz = CITY.P / 2;
  hs = { phase: 'hide', t: 45, dur: 240, sx, sz, playerFound: 0, pings: [] };
  const pr = escRole === 'auto' ? (Math.random() < 0.15 ? 'seeker' : 'hider') : escRole === 'buscar' ? 'seeker' : 'hider';
  const seeker = pr === 'seeker' ? player : pick(bots);
  for (const c of everyone) {
    setRole(c, c === seeker ? 'seeker' : 'hider');
    if (c === seeker) { placeOnGround(c, sx + rand(-2, 2), sz + rand(-1, 1)); c.yaw = 0; continue; }
    const side = randi(0, 3), t = rand(-34, 34), o = CITY.P / 2 + rand(-3.5, 3.5);
    const x = side === 0 ? t : side === 1 ? t : side === 2 ? -o : o, z = side === 0 ? -o : side === 1 ? o : t;
    placeOnGround(c, x, z); c.yaw = rand(0, 6.28);
  }
  placeSpecials();
  for (let i = 0; i < 180; i++) { const q = pick(Math.random() < 0.5 ? hideSpots : bushSpots); if (q) coinF.add(q.x + rand(-1, 1), q.y, q.z + rand(-1, 1), 1); }
  yaw = player.yaw; pitch = -0.15; camDist = 4.2;
  bigMap = false; $('mapbox').classList.remove('big');
  if (pr === 'seeker') banner('Sos el que busca', 4, 'rsb', 'Contá hasta 45 · después encontralos a todos');
  else banner('¡A esconderse!', 4, '', 'Tenés 45 s antes de que salga el buscador');
  feed('Cada vez que encuentran a alguien, se suma a buscar', true);
}
function updateEsc(dt) {
  hs.t -= dt;
  if (hs.phase === 'hide') {
    if (hs.t <= 0) { hs.phase = 'seek'; hs.t = hs.dur; banner('¡Sale el buscador!', 2.5, 'rsb', player.role === 'seeker' ? 'Encontralos: acercate y hacé clic' : 'No te muevas… o corré'); sfxRumble(); }
    else if (hs.t < 5.5 && Math.floor(hs.t) !== Math.floor(hs.t + dt)) sTone(880, 0.1, 0.06, 'square');
    return;
  }
  const hid = everyone.filter((c) => c.alive && real(c) && c.role === 'hider').length;
  if (matchOver) return;
  if (hid === 0) { matchOver = true; endTimer = 3; result = { seekersWin: true }; banner('¡Encontraron a todos!', 3, 'rsb'); }
  else if (hs.t <= 0) { matchOver = true; endTimer = 3; result = { seekersWin: false, left: hid }; banner(`¡Tiempo! Ganan los ${hid} escondidos`, 3); sfxChest(3); }
}

/* --- carrera: un circuito de aros por los caminos de la isla --- */
const RING_G = new THREE.TorusGeometry(4.6, 0.3, 10, 48);
const RING_M = { next: new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.95, toneMapped: false }), soon: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), fin: new THREE.MeshBasicMaterial({ color: 0x46f2e2, transparent: true, opacity: 0.95, toneMapped: false }) };
const PAD_G = new THREE.PlaneGeometry(2.2, 1.1); PAD_G.rotateX(-Math.PI / 2);
function buildRace(track = 'isla') {
  const pts = [];
  if (track === 'ciudad') {
    /* vuelta a la ciudad por las calles: rectas largas y curvas en las esquinas */
    const Lk = (k) => -CITY.E + k * CITY.P, RT = [[1, 1], [1, 8], [3, 8], [3, 2], [6, 2], [6, 8], [8, 8], [8, 1], [1, 1]];
    for (let i = 0; i < RT.length - 1; i++) {
      const A = { x: Lk(RT[i][0]), z: Lk(RT[i][1]) }, Bq = { x: Lk(RT[i + 1][0]), z: Lk(RT[i + 1][1]) }, n = Math.max(1, Math.round(Math.hypot(Bq.x - A.x, Bq.z - A.z) / 40));
      for (let k = i === 0 ? 0 : 1; k <= n; k++) pts.push({ x: lerp(A.x, Bq.x, k / n), z: lerp(A.z, Bq.z, k / n) });
    }
  }
  const names = track === 'ciudad' ? [] : ['La Mansión', 'La Feria', 'Barrio Ñandú', 'Villa Mate', 'Pampa Rota', 'Mina Cóndor', 'Villa Pehuén', 'Cantera Gris', 'La Mansión'];
  const P = names.map((n) => POIS.find((q) => q.n === n));
  for (let i = 0; i < P.length - 1; i++) {
    let A = { x: P[i].x, z: P[i].z }, Bq = { x: P[i + 1].x, z: P[i + 1].z };
    const L0 = Math.hypot(Bq.x - A.x, Bq.z - A.z);
    if (P[i].mansion) { A = { x: A.x + (Bq.x - A.x) / L0 * 44, z: A.z + (Bq.z - A.z) / L0 * 44 }; }
    if (P[i + 1].mansion) { Bq = { x: Bq.x + (A.x - Bq.x) / L0 * 44, z: Bq.z + (A.z - Bq.z) / L0 * 44 }; }
    const L = Math.hypot(Bq.x - A.x, Bq.z - A.z), n = Math.max(1, Math.round(L / 62));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) pts.push({ x: lerp(A.x, Bq.x, k / n), z: lerp(A.z, Bq.z, k / n) });
  }
  const rings = pts.map((q, i) => {
    const nx = pts[Math.min(pts.length - 1, i + 1)], pv = pts[Math.max(0, i - 1)];
    const dir = Math.atan2(nx.x - pv.x, nx.z - pv.z);
    const g = groundHeight(q.x, q.z, terrainH(q.x, q.z) + 30), y = Math.max(g, WATER_Y) + 2.8;
    const m = new THREE.Mesh(RING_G, RING_M.soon); m.position.set(q.x, y, q.z); m.rotation.y = dir; world.add(m);
    return { x: q.x, y, z: q.z, dir, R: 4.6, mesh: m };
  });
  rings[0].mesh.visible = false;
  rings[rings.length - 1].mesh.material = RING_M.fin; rings[rings.length - 1].mesh.scale.setScalar(1.25);
  /* pistas de turbo y cajas sorpresa */
  const pads = [];
  rings.forEach((r, i) => {
    if (i > 0 && i % 3 === 1) for (let k = 0; k < 3; k++) {
      const x = r.x - Math.sin(r.dir) * (8 + k * 1.3), z = r.z - Math.cos(r.dir) * (8 + k * 1.3), y = groundHeight(x, z, terrainH(x, z) + 20) + 0.08;
      const m = new THREE.Mesh(PAD_G, glowMat(0xffb020)); m.position.set(x, y, z); m.rotation.y = r.dir; world.add(m); if (k === 0) pads.push({ x: x - Math.sin(r.dir) * 1.3, z: z - Math.cos(r.dir) * 1.3, y });
    }
    if (i > 0 && i % 4 === 2) for (const o of [-3, 0, 3]) { const x = r.x + Math.cos(r.dir) * o, z = r.z - Math.sin(r.dir) * o; boxF.add(x, groundHeight(x, z, terrainH(x, z) + 20), z, 1); }
  });
  return { rings, pads, track, phase: 'count', t: 5, t0: 0, limit: track === 'ciudad' ? 360 : 390, finished: 0, endAt: 0, rec: [], recT: 0, ghost: null, newRecord: false };
}
/* volver a la pista: al último aro pasado, mirando al próximo */
function backToTrack(c) {
  const R = race; if (!R || c.finishT) return;
  const a = R.rings[Math.max(0, c.ring - 1)], n = R.rings[c.ring] || a, d = Math.hypot(n.x - a.x, n.z - a.z) || 1;
  GX.fx.puff(V3(c.pos.x, c.pos.y + 1, c.pos.z), 0x46f2e2, 1.4, 1.2, 0.6, 0.4);
  placeOnGround(c, a.x + (n.x - a.x) / d * 3 + rand(-1.5, 1.5), a.z + (n.z - a.z) / d * 3 + rand(-1.5, 1.5));
  c.yaw = Math.atan2(n.x - a.x, n.z - a.z); c.vel.set(0, 0, 0); c.ringT = time;
  if (c.ai) { c.ai.stuckCount = 0; c.ai.goalExp = 0; }
  if (c.isPlayer) { yaw = c.yaw; banner('De vuelta en la pista', 1.4); }
}
const ringDist = (c) => { const r = race && race.rings[c.ring]; return r ? Math.hypot(r.x - c.pos.x, r.z - c.pos.z) : 0; };
/* fantasma: la copia de tu mejor vuelta en cada pista */
const ghostKey = (track) => 'eco-fantasma-' + track;
function loadGhost(track) { try { const g = JSON.parse(localStorage.getItem(ghostKey(track))); if (g && g.t > 0 && Array.isArray(g.s) && g.s.length > 40) return g; } catch (e) { /* sin datos */ } return null; }
function makeGhost(g) {
  const H = GX.makeHumanoid(SHOP.equipped().pal, true); H.glider.visible = false;
  const lab = textSprite(`TU RÉCORD ${fmtTime(g.t)}`, '#7ffcf0'); lab.position.y = 2.3; H.root.add(lab);
  world.add(H.root);
  return { g, H, phase: 0 };
}
function updateGhost(dt) {
  const R = race, G = R.ghost;
  if (!G || R.phase !== 'go') return;
  const s = G.g.s, n = s.length / 4, tt = (time - R.t0) / 0.1, i = clamp(Math.floor(tt), 0, n - 2), f = clamp(tt - i, 0, 1), a = i * 4, b = a + 4;
  const x = lerp(s[a], s[b], f), y = lerp(s[a + 1], s[b + 1], f), z = lerp(s[a + 2], s[b + 2], f), yw = s[a + 3] + angDiff(s[a + 3], s[b + 3]) * f;
  const done = tt >= n - 1, sp = done ? 0 : Math.hypot(s[b] - s[a], s[b + 2] - s[a + 2]) / 0.1;
  G.H.root.position.set(x, y, z); G.H.root.rotation.y = yw;
  G.phase += dt * sp * 1.25;
  GX.setHeld(G.H, null, false);
  GX.poseHumanoid(G.H, { dt, near: true, dist: camera.position.distanceTo(G.H.root.position), swim: false, phase: G.phase, speed: sp, t: time, idle: sp < 0.5, state: 'ground', dead: 0, armed: false, aim: 0, reload: 0, recoil: 0, using: false, tool: false, swing: 0 });
}
function setupRace() {
  race = buildRace(raceTrack);
  { const g = loadGhost(raceTrack); if (g) race.ghost = makeGhost(g); }
  const s = race.rings[0], fx = Math.sin(s.dir), fz = Math.cos(s.dir), rx = Math.cos(s.dir), rz = -Math.sin(s.dir);
  everyone.forEach((c, i) => {
    const row = Math.floor(i / 10), col = (i % 10) - 4.5, jitter = c.isPlayer ? 0 : rand(-0.3, 0.3);
    const x = s.x - fx * (3 + row * 2.2) + rx * col * 1.6 + jitter, z = s.z - fz * (3 + row * 2.2) + rz * col * 1.6;
    placeOnGround(c, x, z); c.yaw = s.dir; c.ring = 1; c.ringT = 0;
  });
  /* el jugador larga en la tercera fila, como cualquiera */
  const slot = everyone[24]; if (slot && slot !== player) { const t = player.pos.clone(); player.pos.copy(slot.pos); slot.pos.copy(t); }
  yaw = s.dir; pitch = -0.12; camDist = 4.2;
  bigMap = false; $('mapbox').classList.remove('big');
  banner(raceTrack === 'ciudad' ? 'Carrera · Vuelta a la Ciudad' : 'Carrera · Vuelta a la Isla', 4, '', race.ghost ? `Corrés contra tu fantasma: tu récord es ${fmtTime(race.ghost.g.t)}` : 'Pasá por todos los aros amarillos · las pistas naranjas dan turbo');
  feed('Las cajas doradas te dan objetos para la carrera', true);
}
function updateRace(dt) {
  const R = race;
  if (R.phase === 'count') {
    const before = Math.ceil(R.t); R.t -= dt;
    if (Math.ceil(R.t) !== before && R.t > 0) { banner(String(Math.ceil(R.t)), 0.8); sTone(660, 0.12, 0.08, 'square'); }
    if (R.t <= 0) { R.phase = 'go'; R.t0 = time; R.recT = 0; R.rec.push(+player.pos.x.toFixed(1), +player.pos.y.toFixed(1), +player.pos.z.toFixed(1), +player.yaw.toFixed(2)); banner('¡YA!', 1.2); sTone(1320, 0.3, 0.1, 'square'); }
  } else {
    if (!player.finishT) { R.recT += dt; while (R.recT >= 0.1) { R.recT -= 0.1; R.rec.push(+player.pos.x.toFixed(1), +player.pos.y.toFixed(1), +player.pos.z.toFixed(1), +player.yaw.toFixed(2)); } }
    updateGhost(dt);
    for (const c of everyone) {
      if (!real(c) || !c.alive || c.finishT) continue;
      for (const pd of R.pads) if (Math.abs(pd.x - c.pos.x) < 2.2 && Math.abs(pd.z - c.pos.z) < 2.2 && Math.abs(pd.y - c.pos.y) < 1.5) { if (c.turboT < 2.5) { c.turboT = 2.5; if (c.isPlayer) sTone(500, 0.25, 0.06, 'sawtooth', 1400); } }
      const r = R.rings[c.ring]; if (!r) continue;
      const dh = Math.hypot(r.x - c.pos.x, r.z - c.pos.z), dv = Math.abs(r.y - (c.pos.y + 1));
      if (dh < r.R + 0.8 && dv < r.R + 2.2) {
        c.ring++; c.ringT = time;
        if (c.isPlayer) { sfxRing(); ecoGain(5); GX.fx.ring(V3(r.x, r.y, r.z), 6, 0xffd23f, 0.5, false); }
        if (c.ring >= R.rings.length) {
          c.finishT = time - R.t0; R.finished++; c.place = R.finished; botEmote(c, ['festejo', 'baile', 'saltos', 'giro']);
          if (c.isPlayer) {
            const best = loadGhost(R.track); R.newRecord = !best || c.finishT < best.t;
            if (R.newRecord) { try { localStorage.setItem(ghostKey(R.track), JSON.stringify({ t: c.finishT, s: R.rec })); } catch (e) { /* sin espacio */ } }
            banner(`¡Llegaste ${c.place}º!`, 3.5, c.place <= 3 ? 'rqb' : '', fmtTime(c.finishT) + (R.newRecord ? ' · ¡nuevo récord!' : best ? ` · récord ${fmtTime(best.t)}` : '')); sfxChest(4); R.endAt = time + 10;
          }
          else if (R.finished === 1) feed(`${esc(c.name)} ganó la carrera`, false, true);
        }
      }
    }
    if (!matchOver && ((R.endAt && time > R.endAt) || time - R.t0 > R.limit)) { matchOver = true; endTimer = 0.5; result = { place: player.finishT ? player.place : placeOf(player) }; }
  }
  const nx = player.ring;
  R.rings.forEach((r, i) => { if (i === 0) return; r.mesh.visible = i >= nx && i < nx + 5; if (i < R.rings.length - 1) r.mesh.material = i === nx ? RING_M.next : RING_M.soon; });
}

/* --- lava: balsas de roca que flotan y cosas que caen del cielo --- */
const RAFT_M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
const RAFT_RING = (() => { const g = new THREE.RingGeometry(0.88, 1.22, 30); g.rotateX(-Math.PI / 2); return g; })();
const MARK_G = (() => { const g = new THREE.RingGeometry(1.6, 2.1, 32); g.rotateX(-Math.PI / 2); return g; })();
const BALLOON_C = [0xe84a3a, 0x3a8ae8, 0xf2c23a, 0x4ac86a, 0xc84ab8, 0xff8a3a];
function raftGeo(r) {
  const g = new THREE.CylinderGeometry(r, r * 0.8, 0.7, 11, 1), p = g.attributes.position, sd = rand(0, 100);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * 3 + sd) * 0.09 + Math.sin(a * 5 + sd * 2) * 0.05; p.setX(i, x * k); p.setZ(i, z * k); if (p.getY(i) > 0) p.setY(i, 0.35 + (x * z ? Math.sin(a * 4 + sd) * 0.03 : 0)); }
  const col = new Float32Array(p.count * 3), cA = new THREE.Color(0x6a625b), cB = new THREE.Color(0x2e2624), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) { tmp.copy(p.getY(i) > 0 ? cA : cB).multiplyScalar(0.85 + Math.random() * 0.3); col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals(); return g;
}
function makeRaft(x, z, r, opt = {}) {
  const R = { x, z, r, r2: (r * 0.9) ** 2, vx: 0, vz: 0, base: -50, top: -50, float: false, life: opt.life ?? rand(75, 140), sink: 0, ph: rand(0, 6.28), cur: rand(0, 6.28), fall: opt.fall || 0, warned: false };
  const g = new THREE.Group();
  const rock = new THREE.Mesh(raftGeo(r), RAFT_M); rock.castShadow = true; rock.receiveShadow = true; g.add(rock);
  R.glow = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false });
  for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(BOXG, R.glow); const a = rand(0, 6.28), o = rand(0, r * 0.4); c.scale.set(0.07, 0.02, rand(r * 0.5, r * 1.1)); c.position.set(Math.cos(a) * o, 0.37, Math.sin(a) * o); c.rotation.y = rand(0, 6.28); g.add(c); }
  R.ringM = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  R.ring = new THREE.Mesh(RAFT_RING, R.ringM); R.ring.scale.setScalar(r); R.ring.renderOrder = 3; g.add(R.ring);
  R.mesh = g; world.add(g); rafts.push(R); return R;
}
function rimMax(x, z, r) { let m = terrainH(x, z); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; m = Math.max(m, terrainH(x + Math.cos(a) * r * 0.85, z + Math.sin(a) * r * 0.85)); } return m; }
function raftBlocked(x, z, r) { if (Math.hypot(x, z) > WORLD / 2 - 30) return true; for (const f of foots) if (x > f.minX - r && x < f.maxX + r && z > f.minZ - r && z < f.maxZ + r) return true; return false; }
function seedRafts(n) {
  for (let k = 0, tries = 0; k < n && tries < n * 40; tries++) {
    const x = rand(-WORLD / 2 + 60, WORLD / 2 - 60), z = rand(-WORLD / 2 + 60, WORLD / 2 - 60), th = terrainH(x, z), r = rand(2.3, 3.4);
    if (th < 0.4 || th > 10 || raftBlocked(x, z, r + 2) || rafts.some((q) => Math.hypot(q.x - x, q.z - z) < 30)) continue;
    makeRaft(x, z, r); k++;
  }
}
function removeRaft(R) { const i = rafts.indexOf(R); if (i >= 0) rafts.splice(i, 1); if (R.mesh.parent) R.mesh.parent.remove(R.mesh); R.glow.dispose(); R.ringM.dispose(); R.mesh.children[0].geometry.dispose(); }
function clearLavaExtras() { for (const R of rafts.slice()) removeRaft(R); for (const D of drops) { if (D.mesh && D.mesh.parent) D.mesh.parent.remove(D.mesh); if (D.mark && D.mark.parent) D.mark.parent.remove(D.mark); } rafts = []; drops = []; raftHit = null; }
function updateRafts(dt) {
  for (let i = rafts.length - 1; i >= 0; i--) {
    const R = rafts[i];
    if (R.fall) continue;
    const ground = rimMax(R.x, R.z, R.r) - 0.1, lv = lavaY - 0.32 + Math.sin(time * 1.3 + R.ph) * 0.05;
    R.float = lava.on && lv > ground;
    let base = Math.max(ground, lv);
    if (R.float) {
      R.life -= dt;
      const ang = Math.sin(R.x * 0.006 + time * 0.03) * 2 + Math.cos(R.z * 0.007 - time * 0.025) * 2 + R.cur;
      R.vx += (Math.cos(ang) * 1.1 - R.vx) * Math.min(1, dt * 0.4); R.vz += (Math.sin(ang) * 1.1 - R.vz) * Math.min(1, dt * 0.4);
      const nx = R.x + R.vx * dt, nz = R.z + R.vz * dt;
      if (rimMax(nx, nz, R.r) - 0.1 < lv && !raftBlocked(nx, nz, R.r)) { R.x = nx; R.z = nz; } else { R.vx *= -0.4; R.vz *= -0.4; R.cur += 1.9; }
      if (R.life <= 0) { R.sink += dt * 0.3; base -= R.sink; }
    } else { R.vx = 0; R.vz = 0; }
    R.base = base; R.top = base + 0.7;
    const m = R.mesh; m.position.set(R.x, base + 0.35, R.z);
    if (R.float) { m.rotation.x = Math.sin(time * 1.1 + R.ph) * 0.025; m.rotation.z = Math.cos(time * 0.9 + R.ph) * 0.025; m.rotation.y += dt * 0.04; }
    const warn = R.float && R.life < 10;
    R.ring.visible = R.float; R.ring.position.y = lavaY + 0.06 - (base + 0.35);
    R.glow.opacity = warn ? 0.55 + Math.sin(time * 9) * 0.4 : R.float ? 0.5 : 0.25;
    R.ringM.opacity = warn ? 0.9 : 0.5;
    if (warn && Math.random() < dt * 6) GX.fx.sparks(V3(R.x + rand(-R.r, R.r) * 0.7, lavaY + 0.2, R.z + rand(-R.r, R.r) * 0.7), 3, 0xff7a20, 1.4, 0.1, -2, 0.8);
    if (warn && !R.warned && player && player.raft === R) { R.warned = true; banner('¡Tu balsa se hunde!', 2.2, 'rsb', 'Saltá a otra balsa o a tierra firme'); }
    if (R.top < lavaY - 0.8) removeRaft(R);
  }
}
const CRATE_LOOT = [['escudo', 0.25], ['jetpack', 0.25], ['impulso', 0.22], ['garfio', 0.16], ['alas', 0.12]];
function crateType() { let r = Math.random(); for (const [k, w] of CRATE_LOOT) { if ((r -= w) <= 0) return k; } return 'impulso'; }
function skyDrop() {
  const alive = everyone.filter((c) => c.alive && real(c));
  if (!alive.length) return;
  const who = player && player.alive && Math.random() < 0.45 ? player : pick(alive), raft = Math.random() < 0.55 && rafts.length < 46;
  let x = who.pos.x, z = who.pos.z;
  for (let k = 0; k < 10; k++) {
    const a = rand(0, 6.28), d = rand(8, 30), px = who.pos.x + Math.cos(a) * d, pz = who.pos.z + Math.sin(a) * d;
    if (Math.hypot(px, pz) > WORLD / 2 - 40 || raftBlocked(px, pz, 3)) continue;
    x = px; z = pz; if (!raft || terrainH(px, pz) < lavaY + 1.5) break;
  }
  const D = { kind: raft ? 'raft' : 'caja', x, z, y: 75 + rand(0, 20), vy: raft ? -6 : -4.5, t: 0, type: raft ? null : crateType() };
  const mk = new THREE.Mesh(MARK_G, new THREE.MeshBasicMaterial({ color: raft ? 0xffa040 : 0xffe060, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false })); mk.renderOrder = 3; world.add(mk); D.mark = mk;
  const g = new THREE.Group(); g.position.set(x, D.y, z);
  if (raft) {
    D.raft = makeRaft(x, z, rand(2.4, 3.1), { fall: 1, life: rand(90, 130) }); D.raft.mesh.position.set(x, D.y, z);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, rr = D.raft.r * 0.55, bl = new THREE.Mesh(SPH, new THREE.MeshStandardMaterial({ color: BALLOON_C[i % 6], roughness: 0.35 })); bl.scale.set(0.75, 0.9, 0.75); bl.position.set(Math.cos(a) * rr * 0.6, 4.4 + Math.sin(i * 2.1) * 0.4, Math.sin(a) * rr * 0.6); g.add(bl);
      const st = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(Math.cos(a) * rr, 0.4, Math.sin(a) * rr), V3(bl.position.x, bl.position.y - 0.85, bl.position.z)]), new THREE.LineBasicMaterial({ color: 0xeeeeee })); g.add(st); }
  } else {
    const cr = new THREE.Mesh(GX.itemGeo({ kind: 'caja' }), GX.M.weapon); cr.scale.setScalar(1.25); cr.castShadow = true; g.add(cr); D.crate = cr;
    const ca = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: pick(BALLOON_C), roughness: 0.6, side: THREE.DoubleSide })); ca.scale.y = 0.6; ca.position.y = 3.4; g.add(ca); D.canopy = ca;
    const pts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; pts.push(V3(Math.cos(a) * 1.65, 3.42, Math.sin(a) * 1.65), V3(0, 0.6, 0)); }
    const ln = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xeeeeee })); g.add(ln); D.lines = ln;
  }
  world.add(g); D.mesh = g; drops.push(D);
  if (player && player.alive && Math.hypot(x - player.pos.x, z - player.pos.z) < 60) feed(raft ? 'Baja una balsa con globos cerca tuyo' : 'Cae una caja con paracaídas cerca tuyo', true);
}
function updateDrops(dt) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const D = drops[i]; D.t += dt;
    const lv = lavaY - 0.32, ground = D.kind === 'raft' ? rimMax(D.x, D.z, D.raft.r) - 0.1 : groundHeight(D.x, D.z, D.y + 0.5), floor = Math.max(ground, D.kind === 'raft' ? lv : lavaY + 0.15);
    D.mark.position.set(D.x, Math.max(terrainH(D.x, D.z), lavaY) + 0.12, D.z); D.mark.material.opacity = D.state ? 0 : 0.35 + Math.sin(D.t * 6) * 0.25; D.mark.visible = !D.state;
    if (!D.state) {
      D.y = Math.max(floor, D.y + D.vy * dt); D.mesh.position.set(D.x, D.y, D.z); D.mesh.rotation.y += dt * 0.4;
      if (D.kind === 'raft') D.raft.mesh.position.set(D.x, D.y + 0.35, D.z);
      if (D.y <= floor + 0.01) {
        D.state = 'landed'; D.t = 0;
        const onLava = floor > ground + 0.05, P = V3(D.x, floor + 0.3, D.z), loud = player && Math.hypot(D.x - player.pos.x, D.z - player.pos.z) < 45;
        if (onLava) { GX.fx.sparks(P, 26, 0xff8a2a, 7, 0.16, 6, 1.0); GX.fx.puff(P, 0x3a2e28, 2.6, 2.4, 1, 0.5); } else GX.fx.puff(P, 0xc8b89a, 3, 1.6, 0.6, 0.5);
        if (loud) sTone(onLava ? 160 : 220, 0.18, 0.08, 'triangle');
        if (D.kind === 'raft') { D.raft.fall = 0; D.raft.base = floor; D.raft.mesh.position.y = floor + 0.35; }
        else if (!onLava) { D.state = 'done'; D.mesh.remove(D.canopy); D.mesh.remove(D.lines); spawnLoot(makeGadget(D.type), D.x, D.z, ground); D.mesh.visible = false; }
        else { D.mesh.remove(D.canopy); D.mesh.remove(D.lines); D.float = true; }
      }
    } else if (D.kind === 'raft') {
      for (const o of D.mesh.children) o.position.y += dt * 3.2;
      D.mesh.position.set(D.raft.x, D.raft.base + 0.35, D.raft.z);
      if (D.t > 4) D.state = 'done';
    } else if (D.float) {
      D.y = lavaY + 0.15 + Math.sin(time * 2 + i) * 0.05; D.mesh.position.set(D.x, D.y, D.z); D.mesh.rotation.y += dt * 0.3;
      for (const c of everyone) {
        if (!c.alive || !real(c) || Math.hypot(c.pos.x - D.x, c.pos.z - D.z) > 2.3 || Math.abs(c.pos.y - D.y) > 2.6) continue;
        const it = makeGadget(D.type), left = giveItem(c, it); c.mats.wood += 40;
        if (c.isPlayer) { sfxRing(); banner(left ? 'Mochila llena' : `¡${GADGETS[D.type].n}!`, 1.8, '', left ? 'Igual sumaste 40 de madera' : 'Venía en la caja del cielo · +40 madera'); }
        D.state = 'done'; break;
      }
      if (D.t > 25) D.state = 'done';
    }
    if (D.state === 'done') { if (D.mesh.parent) D.mesh.parent.remove(D.mesh); if (D.mark.parent) D.mark.parent.remove(D.mark); D.mark.material.dispose(); drops.splice(i, 1); }
  }
}

/* --- caza del tesoro --- */
let granPillar = null;
const DIRS = ['norte', 'noreste', 'este', 'sudeste', 'sur', 'sudoeste', 'oeste', 'noroeste'];
const dirName = (dx, dz) => DIRS[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
const roundM = (d) => Math.max(10, Math.round(d / 10) * 10);
function openLand(x, z, r0, r1) {
  for (let i = 0; i < 60; i++) {
    const a = rand(0, 6.28), r = rand(r0, r1), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, th = terrainH(px, pz);
    if (th < 1.5 || Math.abs(px) > WORLD / 2 - 60 || Math.abs(pz) > WORLD / 2 - 60) continue;
    if (groundHeight(px, pz, th + 6) > th + 0.3 || foots.some((o) => px > o.minX - 3 && px < o.maxX + 3 && pz > o.minZ - 3 && pz < o.maxZ + 3)) continue;
    if (nearSolids(px, pz).some((s) => s.kind === 'circle' && Math.hypot(s.x - px, s.z - pz) < s.r + 1.2)) continue;
    return { x: px, y: th, z: pz };
  }
  return null;
}
const SCROLL_G = (() => { const g = new THREE.CylinderGeometry(0.11, 0.11, 0.62, 14); g.rotateZ(Math.PI / 2); return g; })();
const SCROLL_M = new THREE.MeshStandardMaterial({ color: 0xe8d6a8, roughness: 0.8 }), RIBBON_M = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.6 });
function makeClueMesh(q) {
  const g = new THREE.Group(); g.position.set(q.x, q.y, q.z);
  const sc = new THREE.Mesh(SCROLL_G, SCROLL_M); sc.position.y = 1.0; sc.castShadow = true; g.add(sc);
  const rb = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 6, 16), RIBBON_M); rb.rotation.y = Math.PI / 2; rb.position.y = 1.0; g.add(rb);
  const pil = new THREE.Mesh(PILLAR, PILLAR_GOLD); pil.scale.set(0.35, 14, 0.35); pil.renderOrder = 2; g.add(pil);
  world.add(g); return g;
}
function setupMapHunt() {
  const T = tesoro;
  let X = null, c3 = null, c2 = null, c1 = null, P1 = null;
  for (let k = 0; k < 30 && !c1; k++) {
    X = openLand(rand(-380, 380), rand(-380, 380), 0, 30); if (!X) continue;
    c3 = openLand(X.x, X.z, 35, 60); if (!c3) continue;
    c2 = openLand(c3.x, c3.z, 70, 120); if (!c2) continue;
    P1 = POIS.filter((q) => !q.island && !q.mansion).sort((a, b) => Math.hypot(a.x - c2.x, a.z - c2.z) - Math.hypot(b.x - c2.x, b.z - c2.z))[Math.floor(rand(1, 4))];
    c1 = P1 && openLand(P1.x, P1.z, 4, Math.max(8, P1.r * 0.6));
  }
  if (!c1) return;
  const near = (q) => { const P = POIS.filter((p) => !p.island).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]; return P && Math.hypot(P.x - q.x, P.z - q.z) < 160 ? `, cerca de ${P.n}` : ''; };
  const step = (a, b) => `${roundM(Math.hypot(b.x - a.x, b.z - a.z))} metros hacia el ${dirName(b.x - a.x, b.z - a.z)}`;
  T.clues = [c1, c2, c3].map((q) => ({ ...q, mesh: makeClueMesh(q) }));
  T.X = X; T.dug = false;
  T.texts = [`Pista 1 de 3: el mapa marca ${P1.n}. Buscá el pergamino con la luz dorada.`, `Pista 2 de 3: caminá unos ${step(c1, c2)}${near(c2)}.`, `Pista 3 de 3: ahora ${step(c2, c3)}.`, `¡La X está a ${step(c3, X)}! Cuando la veas, cavá con E.`];
  T.hints = [c1, c2, c3, X].map((q, i) => { const R = [38, 28, 20, 9][i], a = rand(0, 6.28), o = rand(0, R * 0.55); return { x: q.x + Math.cos(a) * o, z: q.z + Math.sin(a) * o, r: R }; });
  const xg = new THREE.Group(); xg.position.set(X.x, X.y, X.z);
  const mound = new THREE.Mesh(new THREE.SphereGeometry(1.1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6a5238, roughness: 1 })); mound.scale.y = 0.25; mound.receiveShadow = true; xg.add(mound);
  for (const r of [0.78, -0.78]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.22), RIBBON_M); bar.position.y = 0.3; bar.rotation.y = r; xg.add(bar); }
  xg.visible = false; world.add(xg); T.xMesh = xg;
  for (const c of everyone) c.clue = 0;
  T.hunters = new Set(bots.slice().sort((a, b) => b.pers.greed - a.pers.greed).slice(0, 6));
}
function digTreasure(c) {
  const T = tesoro; if (!T || T.dug) return;
  T.dug = true; T.digger = c; botEmote(c, ['festejo', 'musculos', 'baile']);
  const X = T.X;
  GX.fx.puff(V3(X.x, X.y + 0.6, X.z), 0x6a5238, 3.2, 1.4, 1.2, 0.8); GX.fx.sparks(V3(X.x, X.y + 1, X.z), 60, 0xffd23f, 9, 0.2, 5, 1.2);
  if (T.xMesh) T.xMesh.visible = false;
  const ch = addChest(X.x, X.z, 'chest', rand(0, 6.28), 4, X.y);
  burst(coinF, X.x, X.y, X.z, 26, 1, 2.6); coinF.add(X.x + 1.2, X.y, X.z, 40, { big: 2 });
  openChest(ch, c);
  if (volAt(c.pos) > 0.1 || c.isPlayer) sfxMythic();
  if (c.isPlayer) { stats.bonus += 100; banner('¡Desenterraste el tesoro!', 3, 'rqb', '+100 monedas y un cofre legendario'); }
  else { banner(`${c.name} desenterró el tesoro`, 2.6, '', 'Llegó antes que vos a la X'); feed(`${esc(c.name)} desenterró el tesoro del mapa`, false, true); }
}
function updateMapHunt() {
  const T = tesoro; if (!T || !T.clues || T.dug) return;
  for (const c of everyone) {
    if (!c.alive || !real(c) || c.clue >= 3 || (!c.isPlayer && !T.hunters.has(c))) continue;
    const q = T.clues[c.clue];
    if (Math.hypot(q.x - c.pos.x, q.z - c.pos.z) < 2.4 && Math.abs(q.y - c.pos.y) < 3) {
      c.clue++;
      if (c.isPlayer) { sfxRing(); ecoGain(10); banner(c.clue < 3 ? `¡Pista ${c.clue} de 3!` : '¡Última pista!', 2.2, '', T.texts[c.clue]); feed(T.texts[c.clue], true); if (c.clue >= 3) T.xMesh.visible = true; }
    }
  }
  for (const q of T.clues) q.mesh.children[0].rotation.y += 0.02;
}
function setupTreasure() {
  tesoro = { t: 300, next: 40, gran: null, n: 0 };
  coinF.resp = 45;
  for (const sg of PATHS) { const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az); for (let t = 6; t < L - 6; t += 7) { const x = lerp(sg.ax, sg.bx, t / L), z = lerp(sg.az, sg.bz, t / L); if (terrainH(x, z) > 0.6) coinF.add(x, groundHeight(x, z, terrainH(x, z) + 1), z, 1); } }
  scatterOrbsCoins(0, 260);
  for (const q of hideSpots) if (Math.random() < 0.6) coinF.add(q.x, q.y, q.z, 1);
  placeSpecials();
  for (const c of everyone) { const P = pick(POIS.filter((q) => !q.island)); const q = randomLand(P.x, P.z, P.r + 20); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); }
  setupMapHunt();
  yaw = player.yaw; pitch = -0.15; camDist = 4.2;
  bigMap = false; $('mapbox').classList.remove('big');
  banner('Caza del Tesoro', 4, '', 'Juntá todas las monedas que puedas en 5 minutos');
  feed('Cada tanto aparece el Gran Tesoro: vale 50 monedas', true);
  if (tesoro.texts) feed('Tenés un mapa del tesoro: seguí las pistas hasta la X', true);
}
function spawnGran() {
  const P = pick(POIS.filter((q) => !q.mansion && !q.island));
  const q = randomLand(P.x, P.z, P.r * 0.5), y = groundHeight(q.x, q.z, terrainH(q.x, q.z) + 2);
  const it = coinF.add(q.x, y, q.z, 50, { big: 2.6, gran: true });
  if (!it) return;
  tesoro.gran = it; tesoro.n++;
  granPillar = new THREE.Mesh(PILLAR, PILLAR_GOLD); granPillar.scale.set(2.2, 140, 2.2); granPillar.position.set(q.x, y, q.z); granPillar.renderOrder = 2; world.add(granPillar);
  banner('¡Apareció el Gran Tesoro!', 3, 'rqb', `Cerca de ${P.n} · seguí la columna dorada`); sfxMythic();
}
function granTaken(it, owner) {
  if (granPillar) { world.remove(granPillar); granPillar = null; }
  GX.fx.sparks(V3(it.x, it.y + 1.5, it.z), 60, 0xffd23f, 10, 0.2, 4, 1.2);
  feed(`${esc(dispName(owner))} se llevó el Gran Tesoro (+50)`, owner.isPlayer, true);
  if (owner.isPlayer) banner('¡Gran Tesoro!', 2.5, 'rqb', '+50 monedas');
  tesoro.gran = null; tesoro.next = 45;
}
function updateTreasure(dt) {
  tesoro.t -= dt;
  updateMapHunt();
  if (!tesoro.gran) { tesoro.next -= dt; if (tesoro.next <= 0 && tesoro.t > 25) spawnGran(); }
  if (granPillar) granPillar.scale.x = granPillar.scale.z = 2.2 + Math.sin(time * 3) * 0.4;
  if (tesoro.t <= 0 && !matchOver) { matchOver = true; endTimer = 1.5; result = { place: placeOf(player) }; banner('¡Tiempo!', 2); }
}

/* --- el piso es lava --- */
function lavaHighs() {
  const out = [], S = 22;
  for (let x = -WORLD / 2 + 30; x < WORLD / 2 - 30; x += S) for (let z = -WORLD / 2 + 30; z < WORLD / 2 - 30; z += S) {
    const h = terrainH(x, z); if (h < 6) continue;
    let top = true; for (const [dx, dz] of [[S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S], [S, -S], [-S, S]]) if (terrainH(x + dx, z + dz) > h) { top = false; break; }
    if (top) { let bx = x, bz = z, bh = h; for (let k = 0; k < 20; k++) { const xx = x + rand(-S, S), zz = z + rand(-S, S), hh = terrainH(xx, zz); if (hh > bh) { bh = hh; bx = xx; bz = zz; } } out.push({ x: bx, y: bh, z: bz }); }
  }
  for (let i = 0; i < 40; i++) { const q = landPoint(0, false), h = terrainH(q.x, q.z); if (h > 10) out.push({ x: q.x, y: h, z: q.z }); }
  return out;
}
function setupLava() {
  lava = { phase: 'count', t: 25, on: false, dur: 360, t0: 0, highs: lavaHighs() };
  { const tops = lava.highs.map((h) => h.y).sort((a, b) => b - a); lava.cap = tops.length ? tops[0] - 0.6 : 28; }
  lavaY = -1.2; GX.setLava(true, lavaY);
  placeSpecials();
  lava.dropT = 14; seedRafts(34);
  for (const c of everyone) { const q = vegPoint(); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); c.mats.wood = c.isPlayer ? 150 : c.pers.build > 0.8 ? 220 : 130; c.mats.stone = 60; }
  scatterOrbsCoins(0, 160);
  yaw = player.yaw; pitch = -0.15; camDist = 4.2;
  bigMap = false; $('mapbox').classList.remove('big');
  banner('El Piso es Lava', 4.5, 'rsb', 'En 25 s la lava empieza a subir · buscá altura y construí (Q pared, C rampa)');
  feed('Rompé árboles y piedras con clic para juntar materiales', true);
}
function updateLava(dt) {
  lava.t -= dt;
  if (lava.phase === 'count') {
    if (lava.t < 5.5 && Math.floor(lava.t) !== Math.floor(lava.t + dt)) sTone(440, 0.15, 0.06, 'sawtooth');
    if (lava.t <= 0) { lava.phase = 'rise'; lava.on = true; lava.t = lava.dur; lava.t0 = time; banner('¡La lava sube!', 2.6, 'rsb', 'Si la tocás, quedás afuera'); sfxRumble(); feed('Las balsas de roca flotan sobre la lava, pero con el tiempo se hunden', true); feed('Mirá el cielo: bajan balsas con globos y cajas con paracaídas', true); }
    updateRafts(dt); updateDrops(dt);
    return;
  }
  updateRafts(dt); updateDrops(dt);
  lava.dropT -= dt;
  if (lava.dropT <= 0 && !matchOver) { lava.dropT = rand(6.5, 11); skyDrop(); }
  const e = time - lava.t0; lavaY = Math.min(-1.2 + 0.05 * e + 0.00012 * e * e, lava.cap); GX.setLava(true, lavaY);
  if (!lava.warnTop && lavaY > lava.cap - 3) { lava.warnTop = true; banner('¡La lava llega a lo más alto!', 2.6, 'rsb', 'Solo se salvan la cima, las torres y las balsas'); }
  /* calor que deforma el aire, brasas que suben y humo */
  GX.setHeat(player.alive ? clamp(1 - (player.pos.y - lavaY) / 16, 0, 1) * 0.85 : 0.35);
  for (let k = 0; k < 3; k++) if (Math.random() < dt * 14) { const x = camPos.x + rand(-28, 28), z = camPos.z + rand(-28, 28); if (terrainH(x, z) < lavaY - 0.3) GX.fx.sparks(V3(x, lavaY + 0.15, z), 2, pick([0xff7a20, 0xffb040, 0xff4a10]), 1.0, 0.09, -2.2, rand(1.3, 2.4)); }
  if (Math.random() < dt * 2.2) { const x = camPos.x + rand(-35, 35), z = camPos.z + rand(-35, 35); if (terrainH(x, z) < lavaY - 0.3) GX.fx.puff(V3(x, lavaY + 0.5, z), 0x2e231e, 2.4, 2.8, 1.1, 0.32); }
  if (matchOver) return;
  const n = aliveCount();
  if (n <= 1 || lava.t <= 0) { matchOver = true; endTimer = 2.5; result = { win: player.alive, place: player.alive ? 1 : player.place, survivors: n }; banner(player.alive ? '¡Sobreviviste a la lava!' : 'Fin de la lava', 3, player.alive ? 'rqb' : ''); }
}


/* ---------- partida ---------- */
function clearChars() { for (const c of everyone) if (c.h.root.parent) c.h.root.parent.remove(c.h.root); everyone = []; bots = []; clones = []; decoys = []; }
function startMatch(m = mode) {
  mode = m;
  const kind = m === 'carrera' ? (raceTrack === 'ciudad' ? 'ciudad' : 'isla') : MODES[m].world;
  if (worldUsed || builtKind !== kind) buildWorld(kind);
  worldUsed = true;
  removeLobbyAvatar();
  clearChars();
  time = 0; feedItems = []; renderFeed();
  stats = { tags: 0, outs: 0, coins: 0, chests: 0, ecos: 0, gadgets: 0, builds: 0, bonus: 0, whistles: 0, unlocked: [] };
  ecoE = 0; endTimer = -1; result = null; matchOver = false; landedAnnounced = false; aliveAnnounced = {}; spectating = null;
  clearLavaExtras();
  storm = null; blimp = null; race = null; hs = null; lava = null; tesoro = null; lavaY = -99; timeScale = 1; slowT = 0; mythic = null; granPillar = null;
  blimpMesh.visible = false; GX.setLava(false); GX.setHeat(0);
  player = makeChar({ name: 'Vos', isPlayer: true, avatar: SHOP.equipped() });
  for (let i = 0; i < N_BOTS; i++) { const pers = PERS[PERS_ORDER[i % PERS_ORDER.length]]; const b = makeChar({ name: NAMES[i], pers }); b.ai = newAI(pers); bots.push(b); }
  ({ br: setupBR, esc: setupEsc, carrera: setupRace, tesoro: setupTreasure, lava: setupLava })[m]();
  GX.setGrade(m); document.body.dataset.mode = m;
  if (TOUCH) { touchReset(); $('touch').hidden = false; }
  state = 'playing'; paused = false;
  $('menu').hidden = true; $('shop').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('hud').hidden = false;
  $('hud').dataset.mode = m;
  lastVitals = ''; lastPrompt = ''; lastEcoShown = -1; lastBoard = ''; lastClue = '-'; $('clue').hidden = true;
  renderSlots(); renderMats();
  SHOP.countGame();
}
function reward() {
  const p = player, r = result || {};
  let base = 40, why = '';
  if (mode === 'br') { const pl = p.alive ? 1 : r.place || 99; base = pl === 1 ? 400 : pl <= 5 ? 220 : pl <= 10 ? 150 : pl <= 25 ? 90 : 50; base += stats.tags * 8; why = `Puesto #${pl}`; }
  else if (mode === 'esc') {
    if (p.role === 'hider') { base = 350; why = 'Nadie te encontró'; }
    else if (hs.playerFound) { const sv = hs.playerFound - 45; base = 60 + Math.floor(Math.max(0, sv) / 10) * 8; why = `Aguantaste ${fmtTime(Math.max(0, sv))} escondido`; }
    else { base = 80; why = 'Buscador'; }
    base += stats.tags * 30 + stats.whistles * 15; if (r.seekersWin && p.role === 'seeker') base += 100;
  }
  else if (mode === 'carrera') { const pl = r.place || placeOf(p); base = pl === 1 ? 400 : pl <= 3 ? 300 : pl <= 10 ? 180 : p.finishT ? 120 : 60 + p.ring * 2; why = p.finishT ? `Llegaste ${pl}º` : `Puesto ${pl}º`; }
  else if (mode === 'tesoro') { const pl = r.place || placeOf(p); base = (pl === 1 ? 350 : pl <= 3 ? 250 : pl <= 10 ? 150 : 70); why = `Puesto ${pl}º`; }
  else { const pl = p.alive ? 1 : p.place || 99; base = p.alive ? 380 : pl <= 5 ? 220 : pl <= 10 ? 150 : pl <= 25 ? 90 : 50; why = p.alive ? 'Sobreviviste' : `Puesto #${pl}`; }
  const total = Math.round(base + stats.coins + stats.bonus);
  return { base, coins: stats.coins, bonus: stats.bonus, total, why };
}
function showEnd() {
  state = 'over'; $('touch').hidden = true; if (TOUCH) touchReset();
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* nada */ }
  const p = player, r = result || {};
  let title = '', sub = '';
  if (mode === 'br') { title = p.alive ? '¡Último en brillar!' : `Te apagaste · puesto #${r.place || '?'}`; sub = p.alive ? `Brillaste más que ${N_BOTS} Ecos y que la tormenta.` : r.why === 'storm' ? 'La tormenta te dejó sin luz.' : r.why === 'dark' ? 'Se te terminó la luz: juntá orbes seguido.' : `${esc(r.by || 'Un rival')} te robó la última luz.`; }
  else if (mode === 'esc') { const won = p.role === 'hider'; title = won ? '¡Nadie te encontró!' : r.seekersWin ? '¡Encontraron a todos!' : `Ganaron los ${r.left} escondidos`; sub = won ? 'Ganaste el escondite.' : p.score ? `Encontraste a ${p.score} jugador${p.score === 1 ? '' : 'es'}.` : 'Esta vez no encontraste a nadie.'; }
  else if (mode === 'carrera') { title = p.finishT ? `¡Llegaste ${p.place}º!` : `Puesto ${r.place}º`; sub = p.finishT ? `Tu tiempo: ${fmtTime(p.finishT)}.${race.newRecord ? ' ¡Nuevo récord! La próxima corrés contra este fantasma.' : ''}` : `Pasaste ${p.ring - 1} de ${race.rings.length - 1} aros.`; }
  else if (mode === 'tesoro') { title = r.place === 1 ? '¡El mayor tesoro es tuyo!' : `Puesto ${r.place}º`; sub = `Juntaste ${p.score} monedas.`; }
  else { title = p.alive ? '¡Sobreviviste a la lava!' : `Te alcanzó la lava · puesto #${p.place}`; sub = p.alive ? (r.survivors > 1 ? `Junto con ${r.survivors - 1} más.` : 'Fuiste el último en pie.') : 'La próxima, buscá altura antes.'; }
  const R = reward(); SHOP.addCoins(R.total);
  $('endT').textContent = title; $('endS').innerHTML = sub;
  const tiles = mode === 'br' ? [['Luz robada', stats.tags], ['Apagaste', stats.outs], ['Cofres', stats.chests], ['Tiempo', fmtTime(time)]]
    : mode === 'esc' ? [['Rol', p.role === 'seeker' ? 'Buscador' : 'Escondido'], ['Atrapados', p.score], ['Objetos', stats.gadgets], ['Tiempo', fmtTime(time)]]
    : mode === 'carrera' ? [['Aros', p.ring - 1], ['Puesto', r.place || p.place], ['Objetos', stats.gadgets], ['Tiempo', p.finishT ? fmtTime(p.finishT) : '—']]
    : mode === 'tesoro' ? [['Monedas', p.score], ['Puesto', r.place], ['Cofres', stats.chests], ['Objetos', stats.gadgets]]
    : [['Altura', p.alive ? Math.round(p.pos.y - lavaY) + ' m' : '—'], ['Puesto', p.alive ? 1 : p.place], ['Objetos', stats.gadgets], ['Tiempo', fmtTime(time)]];
  $('endStats').innerHTML = tiles.map(([k, v]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('');
  const un = stats.unlocked.map((id) => SHOP.byId(id).name);
  $('endEco').innerHTML = `<b class="gold">+${R.total} monedas</b> <span class="mini">${esc(R.why)}: ${R.base}${R.coins ? ` · juntadas: ${R.coins}` : ''}${R.bonus ? ` · cofres especiales: ${R.bonus}` : ''}</span>${un.length ? `<br><b class="rq">Desbloqueaste: ${esc(un.join(', '))}</b>` : ''}<br><span class="mini">Ahora tenés <b>${SHOP.coins()}</b> monedas para la tienda.</span>`;
  $('hud').hidden = true; $('end').hidden = false;
}
function checkEnd(dt) {
  if (mode === 'br' && !matchOver && player.alive && aliveCount() === 1) { matchOver = true; result = { win: true, place: 1 }; endTimer = 3; banner('¡Último en brillar!', 3, 'rqb'); sfxChest(4); }
  if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0) showEnd(); }
}

/* ---------- lobby, tienda y vestuario ---------- */
let lobbyAv = null, lobbyId = '', previewId = '', lobbyEmote = null, lobbyFriends = [];
const FRIEND_DANCES = ['baile', 'pasito', 'robot', 'festejo', 'ola'];
function removeLobbyAvatar() { if (lobbyAv && lobbyAv.root.parent) lobbyAv.root.parent.remove(lobbyAv.root); lobbyAv = null; lobbyId = ''; }
function showLobbyAvatar(id) {
  if (!lobby || !GX.humansReady()) return;
  if (lobbyAv && lobbyId === id && lobbyAv.root.parent === world) return;
  removeLobbyAvatar();
  const av = SHOP.byId(id);
  lobbyAv = GX.makeHumanoid(av.pal, false); lobbyId = id;
  if (av.pal.rainbow) rainbowize(lobbyAv);
  lobbyAv.root.position.set(lobby.x, lobby.y, lobby.z); lobbyAv.root.rotation.y = 0.25; lobbyAv.glider.visible = false;
  world.add(lobbyAv.root);
  GX.fx.sparks(V3(lobby.x, lobby.y + 1, lobby.z), 24, 0x46f2e2, 3, 0.08, 1, 0.5);
  makeLobbyFriends();
}
/* amigos Eco que bailan detrás tuyo en el lobby */
function makeLobbyFriends() {
  if (lobbyFriends.length && lobbyFriends[0].H.root.parent === world) return;
  lobbyFriends = [];
  const cx = lobby.x - lobby.off, cz = lobby.z + 4.6;
  [[-1.9, -1.8], [1.7, -1.4], [3.2, -2.6], [4.7, -1.5]].forEach(([dx, dz], i) => {
    const x = lobby.x + dx, z = lobby.z + dz, y = groundHeight(x, z, lobby.y + 2.5), av = SHOP.randomAvatar(), H = GX.makeHumanoid(av.pal, false);
    if (av.pal.rainbow) rainbowize(H);
    H.root.position.set(x, y, z); H.root.rotation.y = Math.atan2(cx - x, cz - z); H.glider.visible = false; world.add(H.root);
    lobbyFriends.push({ H, dance: FRIEND_DANCES[i % FRIEND_DANCES.length], ph: i * 1.7 });
  });
}
function updateLobby(dt) {
  if (!lobbyAv) return;
  lobbyAv.root.rotation.y += dt * 0.25;
  GX.setHeld(lobbyAv, null, false);
  if (lobbyEmote) { lobbyEmote.age += dt; if (lobbyEmote.age > lobbyEmote.dur) lobbyEmote = null; }
  GX.poseHumanoid(lobbyAv, { dt, near: true, dist: 5, swim: false, phase: 0, speed: 0, t: renderTime, idle: true, state: 'ground', dead: 0, armed: false, aim: 0, reload: 0, recoil: 0, using: false, tool: false, swing: 0, emote: lobbyEmote });
  for (const f of lobbyFriends) { GX.setHeld(f.H, null, false); GX.poseHumanoid(f.H, { dt, near: true, dist: 7, swim: false, phase: 0, speed: 0, t: renderTime + f.ph, idle: true, state: 'ground', dead: 0, tool: false, swing: 0, emote: { id: f.dance, age: renderTime + f.ph } }); }
}
function goLobby() {
  state = 'menu'; paused = false;
  clearChars(); clearLavaExtras(); player = null; blimpMesh.visible = false; GX.setLava(false); GX.setHeat(0); GX.setGrade('lobby'); $('touch').hidden = true; delete document.body.dataset.mode; lavaY = -99; storm = null;
  $('hud').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('menu').hidden = false; $('shop').hidden = true;
  showLobbyAvatar(SHOP.wallet().eq); renderMenu();
}
const MODE_INFO = {
  br: ['Battle Royale', 'Último en brillar', 'Saltá del dirigible con 99 Ecos. Tu luz se gasta de a poco: juntá orbes, abrí cofres y robale luz a los demás con un toque. Si te quedás sin luz, quedás afuera. Afuera de la zona, la tormenta te apaga más rápido.'],
  esc: ['Escondite', '100 jugadores · la ciudad', 'Uno busca y 99 se esconden en una ciudad llena de casas, garages, locales, depósitos y parques. Cada uno que encuentran se suma a buscar. Si aguantás escondido hasta el final, ganás. Silbá con H para ganar monedas extra… si te animás.'],
  carrera: ['Carrera de Ecos', 'Dos pistas: isla o ciudad', 'Una carrera de 100 jugadores, por los caminos de la isla o por las calles de la ciudad. Pasá por todos los aros, pisá las pistas de turbo y agarrá cajas doradas. Tu mejor tiempo queda guardado como un fantasma que corre con vos.'],
  tesoro: ['Caza del Tesoro', '5 minutos · monedas', 'Hay más de mil monedas escondidas por la isla: en los caminos, en las casas y en los cofres. Seguí el mapa: tres pistas llevan a una X donde se cava un cofre legendario. Cada tanto aparece el Gran Tesoro. Gana el que junta más.'],
  lava: ['El Piso es Lava', 'Subí o te quemás los pies', 'La lava sube desde el mar. Buscá los cerros, construí rampas, subite a las balsas de roca que flotan y agarrá lo que cae del cielo: jetpacks, burbujas, alas. Ganás si seguís arriba cuando termina.'],
};
function renderMenu() {
  $('coinN').textContent = SHOP.coins();
  const av = SHOP.byId(SHOP.wallet().eq);
  $('avName').textContent = av.name; $('avRar').textContent = SHOP.RARS[av.rar].n; $('avRar').style.color = SHOP.RARS[av.rar].c;
  $('modes').innerHTML = Object.entries(MODE_INFO).map(([k, [n, s]]) => `<button class="mode ${k === mode ? 'on' : ''}" data-m="${k}"><b>${esc(n)}</b><span>${esc(s)}</span></button>`).join('');
  const I = MODE_INFO[mode];
  $('modeDesc').innerHTML = `<b>${esc(I[0])}</b> · ${esc(I[2])}`;
  $('escRow').hidden = mode !== 'esc'; $('raceRow').hidden = mode !== 'carrera'; $('raceTrack').value = raceTrack; $('escRole').value = escRole;
  $('owned').textContent = `${SHOP.wallet().owned.length - 1} / ${SHOP.SHOP_COUNT}`;
}
$('modes').addEventListener('click', (e) => { const b = e.target.closest('.mode'); if (!b) return; mode = b.dataset.m; renderMenu(); });
$('escRole').addEventListener('change', (e) => { escRole = e.target.value; });
$('raceTrack').addEventListener('change', (e) => { raceTrack = e.target.value; });
function setHora(k, save = true) { GX.setTimeOfDay(k); $('hora').value = GX.todName; if (save) { try { localStorage.setItem('eco-hora', GX.todName); } catch (e) { /* sin almacenamiento */ } } }
$('hora').addEventListener('change', (e) => setHora(e.target.value));
/* tienda */
let shopTab = 'tienda', shopRar = -1;
const thumbQueue = []; let thumbBusy = false;
function avatarIcon(av) { return ICONS['av:' + av.id]; }
function queueThumbs(list) {
  for (const av of list) if (!ICONS['av:' + av.id] && !thumbQueue.includes(av)) thumbQueue.push(av);
  if (!thumbBusy) pumpThumbs();
}
function pumpThumbs() {
  if (!thumbQueue.length || !GX.humansReady()) { thumbBusy = false; return; }
  thumbBusy = true;
  const batch = thumbQueue.splice(0, 4);
  try {
    const specs = batch.map((av) => { const H = GX.makeHumanoid(av.pal, false); if (av.pal.rainbow) rainbowize(H); H.mixer.update(0.6); H.root.remove(H.glider); H.root.remove(H.tool); H.root.remove(H.gunMount); return { key: 'av:' + av.id, obj: H.root, ry: 0.45 }; });
    Object.assign(ICONS, GX.makeIcons(specs));
    for (const av of batch) { const img = document.querySelector(`.av[data-id="${av.id}"] img`); if (img && ICONS['av:' + av.id]) { img.src = ICONS['av:' + av.id]; img.classList.add('ok'); } }
  } catch (e) { console.warn('ECO: miniatura', e); }
  setTimeout(pumpThumbs, 30);
}
function renderEmotes(W) {
  $('rarF').hidden = true; $('shopHead').textContent = 'Emotes';
  $('grid').innerHTML = SHOP.EMOTES.map((e) => {
    const R = SHOP.RARS[e.rar], own = W.emotes.includes(e.id), eq = W.emote === e.id;
    const act = own ? (eq ? '<span class="eq">En uso</span>' : '<button class="use" data-a="eqe">Usar</button>') : `<button class="buy" data-a="buye" ${W.coins < e.price ? 'disabled' : ''}><i class="coin"></i>${e.price}</button>`;
    return `<div class="av r${e.rar} ${previewId === 'e:' + e.id ? 'pv' : ''}" data-id="e:${e.id}" style="--rc:${R.c}"><span class="emo">${e.icon}</span><b>${esc(e.name)}</b><span style="color:${R.c}">${esc(R.n)}</span>${act}</div>`;
  }).join('');
}
function renderShop() {
  const W = SHOP.wallet();
  $('shopCoins').textContent = W.coins;
  $('shopTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === shopTab));
  if (shopTab === 'emotes') { renderEmotes(W); return; }
  $('rarF').hidden = false; $('shopHead').textContent = 'Avatares';
  let list = SHOP.AVATARS.filter((a) => (shopTab === 'tienda' ? a.price > 0 && !W.owned.includes(a.id) : W.owned.includes(a.id)));
  if (shopRar >= 0) list = list.filter((a) => a.rar === shopRar);
  if (shopTab === 'tienda') list.sort((a, b) => a.price - b.price);
  $('shopTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === shopTab));
  $('rarF').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.r === shopRar));
  $('grid').innerHTML = list.length ? list.map((a) => {
    const R = SHOP.RARS[a.rar], own = W.owned.includes(a.id), eq = W.eq === a.id, src = avatarIcon(a);
    const act = own ? (eq ? '<span class="eq">En uso</span>' : '<button class="use" data-a="eq">Usar</button>') : `<button class="buy" data-a="buy" ${W.coins < a.price ? 'disabled' : ''}><i class="coin"></i>${a.price}</button>`;
    return `<div class="av r${a.rar} ${previewId === a.id ? 'pv' : ''}" data-id="${a.id}" style="--rc:${R.c}"><img ${src ? `src="${src}" class="ok"` : ''} alt=""><b>${esc(a.name)}</b><span style="color:${R.c}">${esc(R.n)}${a.only ? ' · solo en cofre ' + a.only : ''}</span>${act}</div>`;
  }).join('') : `<p class="empty">${shopTab === 'tienda' ? '¡Ya tenés todos los avatares de esta rareza!' : 'Todavía no tenés avatares de esta rareza.'}</p>`;
  queueThumbs(list);
}
function openShop(tab) { shopTab = tab; previewId = ''; $('menu').hidden = true; $('shop').hidden = false; renderShop(); }
function closeShop() { $('shop').hidden = true; $('menu').hidden = false; previewId = ''; showLobbyAvatar(SHOP.wallet().eq); renderMenu(); }
$('openShop').addEventListener('click', () => openShop('tienda'));
$('openLocker').addEventListener('click', () => openShop('vestuario'));
$('closeShop').addEventListener('click', closeShop);
$('shopTabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { shopTab = b.dataset.t; renderShop(); } });
$('rarF').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { shopRar = +b.dataset.r; renderShop(); } });
$('grid').addEventListener('click', (e) => {
  const card = e.target.closest('.av'); if (!card) return;
  const id = card.dataset.id, act = e.target.closest('button');
  if (id.startsWith('e:')) {
    const eid = id.slice(2), em = SHOP.emoteById(eid);
    if (act && act.dataset.a === 'buye') { if (SHOP.buyEmote(eid)) { sfxChest(em.rar); initAudio(); $('shopMsg').textContent = `¡Compraste el emote ${em.name}! Usalo con la tecla B.`; } }
    else if (act && act.dataset.a === 'eqe') { SHOP.equipEmote(eid); $('shopMsg').textContent = `Ahora tu emote es ${em.name} (tecla B).`; }
    previewId = id; lobbyEmote = { id: eid, age: 0, dur: em.dur + 1 }; renderShop(); return;
  }
  if (act && act.dataset.a === 'buy') { if (SHOP.buy(id)) { sfxChest(SHOP.byId(id).rar); initAudio(); $('shopMsg').textContent = `¡Compraste ${SHOP.byId(id).name}! Ya lo tenés puesto.`; } }
  else if (act && act.dataset.a === 'eq') { SHOP.equip(id); $('shopMsg').textContent = `Ahora usás ${SHOP.byId(id).name}.`; }
  previewId = id; showLobbyAvatar(id); renderShop();
});

/* ---------- bucle ---------- */
let stormFogK = 0, renderTime = 0, ready = false, autoQ = null;
const MENU_FOCUS = V3(0, 5, 0);
function update(dt) {
  time += dt;
  if (blimp) updateBlimp(dt);
  if (storm) updateStorm(dt);
  if (mode === 'esc' && hs) updateEsc(dt);
  else if (mode === 'carrera' && race) updateRace(dt);
  else if (mode === 'tesoro' && tesoro) updateTreasure(dt);
  else if (mode === 'lava' && lava) updateLava(dt);
  updatePlayer(dt);
  for (const b of bots) if (b.alive) botUpdate(b, dt);
  for (const c of clones) if (c.alive) botUpdate(c, dt);
  for (const c of decoys) if (c.alive) botUpdate(c, dt);
  const fr = Math.floor(time * 60) & 1;
  for (const c of everyone) {
    if (c.alive && c.state !== 'blimp') { physics(c, dt); timers(c, dt); if ((c.id & 1) === fr || c.isPlayer) pickups(c); }
    animChar(c, dt);
  }
  updateMythic(dt);
  for (const f of fields()) f.update(dt, time);
  GX.M.chests.forEach((m, i) => { m.emissiveIntensity = (0.1 + Math.min(i, 4) * 0.05) * (1 + 0.7 * Math.sin(time * (4 + i))); });
  GX.M.holo.opacity = 0.42 + 0.12 * Math.sin(time * 8);
  GX.M.cloak.opacity = 0.12 + 0.05 * Math.sin(time * 5);
  for (const ch of chests) {
    if (ch.falling) {
      ch.g.position.y -= 6 * dt;
      if (ch.g.position.y <= ch.y) { ch.g.position.y = ch.y; ch.falling = false; if (ch.balloon) ch.g.remove(ch.balloon); GX.fx.puff(V3(ch.x, ch.y + 0.3, ch.z), 0xc8b89a, 3, 1.2, 0.4, 0.5); }
    } else if (ch.open && ch.openT < 1) { ch.openT += dt; ch.pivot.rotation.x = -Math.min(1, ch.openT / 0.3) * 1.9; ch.glow.visible = false; }
    if (ch.tier >= 5) {
      const U = ch.g.userData;
      if (U.halo) { U.halo.children.forEach((r, i) => { r.rotation.x += dt * (0.9 + i * 0.4); r.rotation.y += dt * (1.3 - i * 0.3); }); U.halo.visible = !ch.open; }
      if (U.pillar) {
        if (!ch.open) { U.pillar.scale.x = U.pillar.scale.z = 1 + 0.25 * Math.sin(time * 3); if (Math.random() < dt * 9) GX.fx.sparks(V3(ch.x + rand(-0.5, 0.5), ch.y + 0.8, ch.z + rand(-0.5, 0.5)), 2, ch.tier === 6 ? SHELL_COLS[randi(0, 6)] : 0xff2b4e, 1.5, 0.18, -3, 1.2); }
        else { ch.burstT += dt; const k = ch.burstT / 1.6; U.pillar.scale.x = U.pillar.scale.z = 1 + k * 9; U.pillar.material.opacity = Math.max(0, 0.6 * (1 - k)); if (k >= 1) { U.pillar.visible = false; ch.g.userData.pillar = null; } }
      }
    }
  }
  for (const L of loot) if (L.alive) { L.model.rotation.y += dt * 1.6; L.model.position.y = 0.72 + Math.sin(time * 2.5 + L.ph) * 0.08; }
  if (storm) GX.storm.set(storm.cx, storm.cz, storm.r, true); else GX.storm.set(0, 0, 9999, false);
  const outside = storm && player.alive && player.state === 'ground' && Math.hypot(player.pos.x - storm.cx, player.pos.z - storm.cz) > storm.r;
  stormFogK = lerp(stormFogK, outside ? 1 : 0, Math.min(1, dt * 2)); GX.setStormFog(stormFogK);
  clones = clones.filter((c) => c.alive || time - c.deathT < 1);
  decoys = decoys.filter((c) => c.alive || time - c.deathT < 1);
  updateCamera(dt);
  updateHUD(dt);
  checkEnd(dt);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
  if (!ready) return;
  if (slowT > 0) { slowT -= dt; timeScale = slowT > 0 ? Math.min(1, timeScale + dt * 0.4) : 1; }
  rainbowT += dt; for (const m of RAINBOW_MATS) m.color.setHSL((rainbowT * 0.22 + (m.userData.ph || 0)) % 1, 0.95, 0.62);
  if (state === 'playing' && !paused) update(dt * timeScale);
  else if (state === 'menu') { updateCamera(dt); updateLobby(dt); GX.storm.set(0, 0, 9999, false); GX.setStormFog(0); }
  else if (state === 'over') { yaw += dt * 0.15; updateCamera(dt); }
  if (state !== 'playing' || !paused) { GX.fx.update(dt); updateDmgNumbers(dt); }
  if (AC) updateAmbient(dt);
  renderTime += dt;
  let focus = MENU_FOCUS, ext = 210;
  if (state === 'menu' && lobby) { focus = V3(lobby.x, lobby.y, lobby.z); ext = 40; }
  else if (player && state !== 'menu') { if (player.state === 'blimp') { focus = V3(blimp.pos.x, 5, blimp.pos.z); ext = 140; } else { focus = player.alive || !spectating ? player.pos : spectating.pos; ext = GX.Q.shadowExt; } }
  GX.shadowExtent(ext);
  if (window.__camO) { camera.position.fromArray(window.__camO[0]); camera.lookAt(...window.__camO[1]); }
  GX.render(dt, renderTime, focus);
  if (autoQ && state === 'menu') {
    autoQ.t += raw; if (autoQ.t > 1.2) { autoQ.sum += raw; autoQ.n++; }
    if (autoQ.t > 4) {
      const avg = autoQ.sum / Math.max(1, autoQ.n);
      if (avg > 0.028 && GX.qName !== 'baja') { setQuality(GX.qName === 'alta' ? 'media' : 'baja', true); autoQ = { t: 0, n: 0, sum: 0 }; }
      else autoQ = null;
    }
  }
}

/* ---------- entrada ---------- */
const GAME_KEYS = new Set(['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyC', 'KeyV', 'KeyG', 'KeyH', 'KeyM', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ShiftLeft', 'ShiftRight']);
addEventListener('keydown', (e) => {
  if (state !== 'playing') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (!locked) { paused ? resume() : pause(); } return; }
  if (paused) return;
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (!keys[e.code]) { keys[e.code] = true; onKey(e.code); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const canvas = GX.canvas;
canvas.addEventListener('mousedown', (e) => {
  if (state !== 'playing' || paused) return;
  if (!locked && !fallbackLook) requestLock();
  if (e.button === 0) { mouseDown = true; mouseEdge = true; }
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (state !== 'playing' || paused) return;
  if (!locked && !fallbackLook) return;
  yaw -= (e.movementX || 0) * 0.0022; pitch = clamp(pitch - (e.movementY || 0) * 0.0022, -1.25, 1.2);
});
addEventListener('wheel', (e) => {
  if (state !== 'playing' || paused || !player || !player.alive) return;
  const order = [-1, 0, 1, 2, 3, 4].filter((i) => i === -1 || player.inv[i]);
  const k = order.indexOf(player.sel), n = order[(k + (e.deltaY > 0 ? 1 : -1) + order.length) % order.length];
  selectSlot(player, n);
}, { passive: true });
function requestLock() {
  try {
    const r = canvas.requestPointerLock();
    if (r && typeof r.catch === 'function') r.catch(() => { fallbackLook = true; });
  } catch (e) { fallbackLook = true; }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  if (locked) fallbackLook = false;
  if (!locked && state === 'playing' && !paused) pause();
});
document.addEventListener('pointerlockerror', () => { fallbackLook = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'playing') pause(); });
/* ---------- controles táctiles (celular y tablet) ---------- */
const TOUCH = /[?&]tactil=1/.test(location.search) || ((matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1) && !matchMedia('(hover: hover) and (pointer: fine)').matches);
const touchMove = { on: false, x: 0, y: 0, id: null, ox: 0, oy: 0 };
let touchLook = null;
function touchReset() { touchMove.on = false; touchMove.x = touchMove.y = 0; touchLook = null; $('tStick').hidden = true; $('touch').querySelectorAll('.tb.on').forEach((b) => b.classList.remove('on')); }
function goFullscreen() { try { const d = document.documentElement, r = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen && d.webkitRequestFullscreen(); if (r && r.then) r.then(() => { try { const o = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (o && o.catch) o.catch(() => {}); } catch (e) { /* sin bloqueo de orientación */ } }).catch(() => {}); } catch (e) { /* sin pantalla completa */ } }
if (TOUCH) {
  document.body.classList.add('touch'); fallbackLook = true;
  const T = $('touch'), stick = $('tStick'), knob = $('tKnob'), R = 56;
  T.addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || paused || e.target.closest('[data-k]')) return;
    e.preventDefault();
    if (e.clientX < innerWidth * 0.42 && !touchMove.on) { touchMove.on = true; touchMove.id = e.pointerId; touchMove.ox = e.clientX; touchMove.oy = e.clientY; stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; knob.style.transform = ''; stick.hidden = false; }
    else if (!touchLook) touchLook = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  T.addEventListener('pointermove', (e) => {
    if (touchMove.on && e.pointerId === touchMove.id) { let dx = e.clientX - touchMove.ox, dy = e.clientY - touchMove.oy; const L = Math.hypot(dx, dy); if (L > R) { dx *= R / L; dy *= R / L; } touchMove.x = dx / R; touchMove.y = -dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    else if (touchLook && e.pointerId === touchLook.id) { yaw -= (e.clientX - touchLook.x) * 0.0062; pitch = clamp(pitch - (e.clientY - touchLook.y) * 0.0062, -1.25, 1.2); touchLook.x = e.clientX; touchLook.y = e.clientY; }
  });
  const tEnd = (e) => { if (touchMove.on && e.pointerId === touchMove.id) { touchMove.on = false; touchMove.x = touchMove.y = 0; stick.hidden = true; } if (touchLook && e.pointerId === touchLook.id) touchLook = null; };
  T.addEventListener('pointerup', tEnd); T.addEventListener('pointercancel', tEnd);
  T.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); if (state !== 'playing') return;
      if (k === 'pause') { paused ? resume() : pause(); return; }
      if (paused) return;
      b.classList.add('on');
      if (k === 'use') { mouseDown = true; mouseEdge = true; } else if (!keys[k]) { keys[k] = true; onKey(k); }
    });
    const up = () => { b.classList.remove('on'); if (k === 'use') mouseDown = false; else if (k !== 'pause') keys[k] = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
  $('mats').addEventListener('pointerdown', (e) => { if (state === 'playing' && !paused) { e.preventDefault(); onKey('KeyV'); } });
  $('slots').addEventListener('pointerdown', (e) => {
    if (state !== 'playing' || paused || !player || !player.alive) return;
    const s = e.target.closest('.slot'); if (!s) return; e.preventDefault();
    const i = [...$('slots').children].indexOf(s);
    if (i === 0) selectSlot(player, -1); else if (i <= 5) { if (player.inv[i - 1]) selectSlot(player, i - 1); } else onKey('KeyG');
  });
}
function pause() { paused = true; for (const k in keys) keys[k] = false; mouseDown = false; if (TOUCH) touchReset(); $('pause').hidden = false; }
function resume() { paused = false; $('pause').hidden = true; last = performance.now(); if (!TOUCH) requestLock(); canvas.focus(); }
function play() { if (!ready) return; initAudio(); if (TOUCH) goFullscreen(); startMatch(mode); if (!TOUCH) requestLock(); canvas.focus(); }
$('play').addEventListener('click', play);
$('again').addEventListener('click', play);
$('toLobby').addEventListener('click', goLobby);
$('quit').addEventListener('click', () => { goLobby(); });
$('resume').addEventListener('click', resume);

function setQuality(name, auto = false) {
  GX.applyQuality(name);
  if (!auto) { autoQ = null; try { localStorage.setItem('eco-quality', name); } catch (e) { /* sin almacenamiento */ } }
  for (const id of ['quality', 'quality2']) { const el = $(id); if (el) el.value = GX.qName; }
  const note = $('qnote'); if (note) note.textContent = auto ? 'Ajustada automáticamente según tu equipo' : '';
}
for (const id of ['quality', 'quality2']) $(id).addEventListener('change', (e) => setQuality(e.target.value));

/* ---------- arranque ---------- */
(async () => {
  const bar = $('loadBar'), txt = $('loadTxt');
  await GX.init((k) => { bar.style.width = Math.round(k * 100) + '%'; txt.textContent = `Generando el mundo… ${Math.round(k * 100)}%`; });
  let saved = null; try { saved = localStorage.getItem('eco-quality'); } catch (e) { saved = null; }
  buildWorld('isla');
  try {
    const specs = [{ key: 'p', item: { kind: 'p' }, ry: 0, rz: -0.6 }];
    for (const t of GKEYS) specs.push({ key: 'g:' + t, item: { kind: 'g', type: t, rar: GADGETS[t].rar }, ry: 0.5, rx: 0.3 });
    specs.push({ key: 'hand', item: { kind: 'orb' }, ry: 0, rx: 0 });
    const fig = GX.ecoFigure(); if (fig) specs.push({ key: 'eco', obj: fig, ry: 0.4 });
    Object.assign(ICONS, GX.makeIcons(specs));
  } catch (e) { console.warn('ECO: íconos no disponibles', e); }
  setQuality(saved || 'alta', !saved);
  { let h = null; try { h = localStorage.getItem('eco-hora'); } catch (e) { h = null; } setHora(h || 'mediodia', false); }
  $('qnote').textContent = '';
  ready = true;
  $('loading').hidden = true; $('play').disabled = false;
  if (!saved) autoQ = { t: 0, n: 0, sum: 0 };
  showLobbyAvatar(SHOP.wallet().eq);
  renderMenu();
  queueThumbs(SHOP.AVATARS.filter((a) => SHOP.owns(a.id)));
})();
requestAnimationFrame(frame);

/* gancho para pruebas automáticas */
window.__eco = {
  measure() { const I = GX.renderer.info; I.autoReset = false; I.reset(); window.__eco.frame(1 / 60); const r = { calls: I.render.calls, tris: I.render.triangles }; I.autoReset = true; return r; }, setLod: (v) => { GX.Q.lod = v; },
  get state() { return state; }, get touch() { return TOUCH; }, get touchMove() { return touchMove; }, get lobbyFriends() { return lobbyFriends; }, emote: (id) => startEmote(player, id), get player() { return player; }, get bots() { return bots; }, get everyone() { return everyone; }, get storm() { return storm; }, get time() { return time; },
  get chests() { return chests; }, get loot() { return loot; }, get clones() { return clones; }, get decoys() { return decoys; }, get ready() { return ready; }, keys,
  get mode() { return mode; }, get hs() { return hs; }, get race() { return race; }, get lava() { return lava; }, get lavaY() { return lavaY; }, get rafts() { return rafts; }, get drops() { return drops; }, skyDrop, get tesoro() { return tesoro; },
  get hideSpots() { return hideSpots; }, get yards() { return yards.filter((q) => q.built); }, get bushSpots() { return bushSpots; }, get lobby() { return lobby; }, get fields() { return { coin: coinF, orb: orbF, box: boxF }; },
  start: (m) => { startMatch(m || mode); fallbackLook = true; },
  setRole: (r) => { escRole = r; }, setTrack: (t) => { raceTrack = t; }, ghostOf: (t) => loadGhost(t),
  step: (sec, dt = 1 / 30) => { for (let t = 0; t < sec && state === 'playing'; t += dt) update(dt); GX.fx.update(dt); if (window.__camO) { camera.position.fromArray(window.__camO[0]); camera.lookAt(...window.__camO[1]); } GX.render(dt, renderTime += dt, player ? player.pos : MENU_FOCUS); },
  frame: (dt = 1 / 30) => { if (state === 'menu') { updateCamera(dt); updateLobby(dt); } GX.fx.update(dt); GX.render(dt, renderTime += dt, state === 'menu' && lobby ? V3(lobby.x, lobby.y, lobby.z) : player ? player.pos : MENU_FOCUS); },
  cam: (pos, look) => { window.__camO = pos ? [pos, look] : null; },
  key: (code) => onKey(code), click: () => { mouseEdge = true; },
  look: (y, p) => { yaw = y; pitch = p; },
  give: (type) => giveItem(player, makeGadget(type)), use: (i) => useGadget(player, i),
  ecoFull: () => { ecoE = 100; }, coins: (n) => SHOP.addCoins(n), shop: SHOP,
  setQuality: (q) => setQuality(q), noAuto: () => { autoQ = null; }, hora: (k) => setHora(k, false), whistle: () => whistle(player),
  h: (x, z) => terrainH(x, z), lobbyGo: goLobby, openShop, closeShop,
  interact: () => { const f = findInteract(player); return f ? (f.ch ? { ch: f.ch.tier, x: f.ch.x, z: f.ch.z } : { L: f.L.item.type }) : null; },
  forceMythic: () => { mythicForce = true; }, get mythic() { return mythic; },
  icons: () => ICONS, showEnd: () => { result = result || {}; showEnd(); },
  aimAt: (x, y, z) => { for (let i = 0; i < 6; i++) { updateCamera(0.5); const dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z; yaw = Math.atan2(dx, dz); pitch = Math.atan2(dy, Math.hypot(dx, dz)); } updateCamera(0.5); },
  rinfo: () => ({ ...GX.renderer.info.render }), nsolids: () => solids.length,
  get foots() { return foots; }, get REG() { return REG; }, region: (x, y, z) => regionAt(x, y, z), gh: (x, z, y) => groundHeight(x, z, y),
};

