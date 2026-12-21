/* =========================================================
   ECO — Bananín (personaje de Bruno)
   Una banana entera con cara, que va sobre el esqueleto de un personaje:
   los brazos y las piernas son del cuerpo de abajo y la banana tapa el
   torso y la cabeza. Cinco versiones: Común, Raro, Épico, Legendario y ???
   (cibernético, con ojos turquesa y una placa de metal en el ojo izquierdo).
   La banana mira hacia +z; el origen está en la punta de abajo.
   ========================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const BANANA_H = 1.12;
const center = (t) => V(Math.sin(t * Math.PI) * 0.03 + t * t * 0.085, t * BANANA_H, -Math.sin(t * Math.PI) * 0.055 + t * t * 0.03);
const radius = (t) => 0.05 + 0.19 * Math.min(sm(0, 0.16, t), 1 - sm(0.84, 1, t)) + 0.028 * Math.sin(t * Math.PI);
/* punto de la cáscara y su normal: t a lo largo (0 abajo, 1 arriba), a alrededor (0 = adelante) */
export function surf(t, a, off = 0) {
  const c = center(t), r = radius(t) * (1 + 0.055 * Math.cos(5 * a)) + off;
  const n = V(Math.sin(a), 0, Math.cos(a) * 0.92).normalize();
  return { p: V(c.x + Math.sin(a) * r, c.y, c.z + Math.cos(a) * r * 0.92), n };
}

let TEX = null;
function skinTextures() {
  if (TEX) return TEX;
  const W = 512, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), bv = document.createElement('canvas'); bv.width = W; bv.height = H; const b = bv.getContext('2d');
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  /* color a lo largo: punta oscura, verdoso, amarillo maduro, verdoso arriba */
  const g = x.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, '#2a2012'); g.addColorStop(0.025, '#5a4a1c'); g.addColorStop(0.06, '#a6b03a'); g.addColorStop(0.14, '#e8d03a');
  g.addColorStop(0.5, '#f4d63e'); g.addColorStop(0.84, '#ecd23c'); g.addColorStop(0.93, '#b8c040'); g.addColorStop(1, '#7a8a2c');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);
  /* las cinco aristas de la cáscara: un poco más verdes y en relieve */
  for (let k = 0; k <= 5; k++) {
    const u = (k / 5) * W;
    const lg = x.createLinearGradient(u - 18, 0, u + 18, 0); lg.addColorStop(0, 'rgba(120,120,20,0)'); lg.addColorStop(0.5, 'rgba(150,150,30,0.35)'); lg.addColorStop(1, 'rgba(120,120,20,0)');
    x.fillStyle = lg; x.fillRect(u - 18, 0, 36, H);
    const bg = b.createLinearGradient(u - 14, 0, u + 14, 0); bg.addColorStop(0, '#808080'); bg.addColorStop(0.5, '#a8a8a8'); bg.addColorStop(1, '#808080');
    b.fillStyle = bg; b.fillRect(u - 14, 0, 28, H);
  }
  /* vetas finas a lo largo */
  x.globalAlpha = 0.08; for (let i = 0; i < 90; i++) { const u = rnd() * W; x.strokeStyle = rnd() < 0.5 ? '#8a6a10' : '#fff6a0'; x.lineWidth = 1 + rnd() * 2; x.beginPath(); x.moveTo(u, H * 0.05); x.lineTo(u + (rnd() - 0.5) * 12, H * 0.95); x.stroke(); }
  x.globalAlpha = 1;
  /* pintitas de banana madura (azúcar) */
  for (let i = 0; i < 260; i++) {
    const u = rnd() * W, v = H * (0.1 + rnd() * 0.78), r = 1.5 + Math.pow(rnd(), 3) * 7;
    const sg = x.createRadialGradient(u, v, 0, u, v, r); sg.addColorStop(0, 'rgba(70,45,15,0.85)'); sg.addColorStop(1, 'rgba(110,75,20,0)');
    x.fillStyle = sg; x.beginPath(); x.ellipse(u, v, r, r * (1 + rnd()), 0, 0, Math.PI * 2); x.fill();
    b.fillStyle = 'rgba(60,60,60,0.6)'; b.beginPath(); b.arc(u, v, r * 0.6, 0, Math.PI * 2); b.fill();
  }
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping;
  const bump = new THREE.CanvasTexture(bv); bump.wrapS = THREE.RepeatWrapping;
  TEX = { map, bump };
  return TEX;
}
let GEO = null;
function bananaGeometry() {
  if (GEO) return GEO;
  const NS = 72, NR = 30, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    for (let j = 0; j <= NR; j++) { const a = (j / NR) * Math.PI * 2, { p } = surf(t, a); pos.push(p.x, p.y, p.z); uv.push(j / NR, t); }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) { const a = i * (NR + 1) + j, b = a + NR + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const bot = pos.length / 3, c0 = center(0); pos.push(c0.x, c0.y - 0.02, c0.z); uv.push(0.5, 0);
  for (let j = 0; j < NR; j++) idx.push(bot, j + 1, j);
  const top = pos.length / 3, c1 = center(1); pos.push(c1.x, c1.y + 0.01, c1.z); uv.push(0.5, 1);
  const last = NS * (NR + 1); for (let j = 0; j < NR; j++) idx.push(top, last + j, last + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  GEO = g; return g;
}
const mats = new Map();
const mat = (key, make) => { let m = mats.get(key); if (!m) { m = make(); mats.set(key, m); } return m; };
const STD = (o) => new THREE.MeshStandardMaterial(o);
const glow = (hex, k = 2.2) => mat('glow' + hex + k, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false }));

/* pone una pieza sobre la cáscara, mirando hacia afuera */
function onSkin(g, mesh, t, a, off = 0, spin = 0) {
  const { p, n } = surf(t, a, off);
  mesh.position.copy(p);
  mesh.quaternion.setFromUnitVectors(V(0, 0, 1), n);
  if (spin) mesh.rotateZ(spin);
  g.add(mesh); return mesh;
}
function eye(g, t, a, iris, glowIris = false) {
  const white = new THREE.Mesh(new THREE.SphereGeometry(0.052, 24, 16), mat('eyew', () => STD({ color: 0xfbfbf6, roughness: 0.12 })));
  white.scale.set(1, 1.15, 0.62); onSkin(g, white, t, a, -0.008);
  const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.027, 18, 12), glowIris ? glow(iris, 1.6) : mat('pup' + iris, () => STD({ color: iris, roughness: 0.08 })));
  pupil.scale.set(1, 1.1, 0.5); onSkin(g, pupil, t + 0.004, a * 0.92, 0.022);
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), glow(0xffffff, 1.4)); onSkin(g, dot, t + 0.016, a * 0.86, 0.03);
  return white;
}
function smile(g, t, color, glowing = false) {
  const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, a = -0.42 + u * 0.84, { p, n } = surf(t - Math.sin(u * Math.PI) * 0.045, a, 0.004); pts.push(p.addScaledVector(n, 0.002)); }
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.011, 8), glowing ? glow(color, 1.8) : mat('mouth' + color, () => STD({ color, roughness: 0.4 })));
  g.add(m);
}
function shorts(g, color, stripe = null) {
  const cloth = mat('short' + color, () => STD({ color, roughness: 0.86 }));
  const y0 = -0.24, h = 0.34;
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.24, h, 32, 1, true), cloth); tube.position.set(0, y0 + h / 2, 0.0); tube.material.side = THREE.DoubleSide; g.add(tube);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 8, 32), mat('band' + color, () => STD({ color: new THREE.Color(color).multiplyScalar(0.7), roughness: 0.8 }))); band.rotation.x = Math.PI / 2; band.position.y = y0 + h; g.add(band);
  /* la costura del medio del dibujo */
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, h * 0.75, 0.01), mat('seam', () => STD({ color: 0x1a1a1a, roughness: 0.7 }))); seam.position.set(0, y0 + h * 0.36, 0.232); seam.rotation.x = -0.09; g.add(seam);
  if (stripe !== null) for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.02, h * 0.96, 0.01), stripe === 0x30ffe8 ? glow(stripe, 1.8) : mat('st' + stripe, () => STD({ color: stripe, roughness: 0.6 }))); st.position.set(s * 0.222, y0 + h / 2, 0); st.rotation.z = s * 0.09; st.rotation.y = s * Math.PI / 2; g.add(st); }
}
function stem(g, metal = false) {
  const c = center(1);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.13, 6), metal ? mat('stemM', () => STD({ color: 0x8a929c, metalness: 0.9, roughness: 0.3 })) : mat('stem', () => STD({ color: 0x6a5a2a, roughness: 0.85 })));
  m.position.set(c.x + 0.02, c.y + 0.05, c.z); m.rotation.z = -0.25; g.add(m);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.03, 0.02, 6), metal ? glow(0x30ffe8, 1.5) : mat('stemT', () => STD({ color: 0x2a2010, roughness: 0.9 })));
  tip.position.set(c.x + 0.036, c.y + 0.115, c.z); tip.rotation.z = -0.25; g.add(tip);
}
function cape(g, color, trim = null) {
  const cloth = mat('cape' + color, () => STD({ color, roughness: 0.75, side: THREE.DoubleSide }));
  const geo = new THREE.CylinderGeometry(0.3, 0.46, 1.0, 24, 6, true, Math.PI * 0.62, Math.PI * 0.76);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i); p.setZ(i, p.getZ(i) - (0.5 - yy) * 0.08); p.setX(i, p.getX(i) + Math.sin(yy * 9 + p.getX(i) * 6) * 0.015); } geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, cloth); m.position.set(0.02, 0.38, -0.03); g.add(m);
  if (trim) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 24, Math.PI * 0.76), mat('trim' + trim, () => STD({ color: trim, roughness: 0.95 }))); t.rotation.set(Math.PI / 2, 0, Math.PI * 0.12 + Math.PI); t.position.set(0.02, 0.88, -0.07); g.add(t); }
}
function crown(g) {
  const gold = mat('gold', () => STD({ color: 0xffcf4a, metalness: 1, roughness: 0.2 })), c = center(0.9);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.08, 32, 1, true), gold); base.material.side = THREE.DoubleSide; base.position.set(c.x, c.y + 0.03, c.z); g.add(base);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 4), gold); sp.position.set(c.x + Math.sin(a) * 0.165, c.y + 0.11, c.z + Math.cos(a) * 0.155); g.add(sp); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.018), mat('gem' + (i % 3), () => STD({ color: [0xe8203a, 0x2a6aff, 0x30c860][i % 3], roughness: 0.05, metalness: 0.2 }))); gem.position.set(c.x + Math.sin(a) * 0.172, c.y + 0.03, c.z + Math.cos(a) * 0.162); g.add(gem); }
}
function cap(g, color) {
  const cl = mat('cap' + color, () => STD({ color, roughness: 0.7 })), c = center(0.9);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), cl); dome.position.set(c.x, c.y - 0.01, c.z); dome.scale.set(1, 0.7, 1); g.add(dome);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.014, 24, 1, false, -Math.PI / 2, Math.PI), cl); brim.position.set(c.x, c.y - 0.01, c.z + 0.12); brim.scale.set(1, 1, 1.15); g.add(brim);
  const btn = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), cl); btn.position.set(c.x, c.y + 0.11, c.z); g.add(btn);
}
function sunglasses(g, t) {
  const fr = mat('sgf', () => STD({ color: 0x111111, roughness: 0.3 })), ln = mat('sgl', () => STD({ color: 0x0a1a2a, roughness: 0.04, metalness: 0.6 }));
  for (const s of [-1, 1]) { const L = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.016, 24), ln); L.rotation.x = Math.PI / 2; L.scale.set(1.1, 1, 0.9); onSkin(g, L, t, s * 0.33, 0.03); const R = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.007, 6, 24), fr); R.scale.set(1.1, 0.9, 1); onSkin(g, R, t, s * 0.33, 0.036); }
  const br = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.012), fr); onSkin(g, br, t + 0.01, 0, 0.035);
}
function mask(g, t) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 8, 48, Math.PI * 1.15), mat('mask', () => STD({ color: 0x15151a, roughness: 0.6 })));
  const c = center(t), r = radius(t) + 0.004; m.scale.set(r, r * 0.92, 1.4); m.rotation.set(Math.PI / 2, 0, Math.PI * 0.42 + Math.PI); m.position.set(c.x, c.y, c.z); g.add(m);
}
function belt(g) {
  const b = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.028, 8, 32), mat('belt', () => STD({ color: 0xe8b020, metalness: 0.8, roughness: 0.3 }))); b.rotation.x = Math.PI / 2; b.position.y = 0.13; g.add(b);
  const badge = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.08, 0.025, 2, 0.01), mat('badge', () => STD({ color: 0xc81e28, roughness: 0.4 }))); onSkin(g, badge, 0.12, 0, 0.015);
  const B = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.006, 6, 16, Math.PI * 1.6), mat('gold', () => STD({ color: 0xffcf4a, metalness: 1, roughness: 0.2 }))); onSkin(g, B, 0.12, 0, 0.03);
}
/* ??? cibernético: placa de metal en el ojo izquierdo, circuitos turquesa, antena */
function cyber(g) {
  const metal = mat('cyM', () => STD({ color: 0x9aa3ad, metalness: 0.95, roughness: 0.28 })), dark = mat('cyD', () => STD({ color: 0x2a2f36, metalness: 0.8, roughness: 0.35 })), T = 0x30ffe8;
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.13, 0.03, 3, 0.012), metal); onSkin(g, plate, 0.705, 0.36, 0.008);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 8, 24), dark); onSkin(g, ring, 0.705, 0.36, 0.03);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 24), glow(T, 2.4)); lens.rotation.x = Math.PI / 2; onSkin(g, lens, 0.705, 0.36, 0.028);
  for (const [dt, da] of [[0.045, 0.1], [0.045, -0.1], [-0.045, 0.1], [-0.045, -0.1]]) { const rv = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), dark); onSkin(g, rv, 0.705 + dt, 0.36 + da * 1.6, 0.03); }
  const wire = (pts, k = 1.6) => g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0055, 6), glow(T, k)));
  const path = (t0, t1, a0, a1, wob) => { const pts = []; for (let i = 0; i <= 12; i++) { const u = i / 12, t = t0 + (t1 - t0) * u, a = a0 + (a1 - a0) * u + Math.round(Math.sin(u * 6 + wob)) * 0.08; pts.push(surf(t, a, 0.004).p); } return pts; };
  wire(path(0.62, 0.3, 0.55, 0.95, 1)); wire(path(0.66, 0.2, 0.62, 1.4, 2)); wire(path(0.8, 0.45, -0.5, -1.1, 3)); wire(path(0.4, 0.15, -0.3, -0.9, 4));
  for (const [t, a] of [[0.3, 0.95], [0.2, 1.4], [0.45, -1.1], [0.15, -0.9]]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), glow(T, 2)); onSkin(g, n, t, a, 0.006); }
  const panel = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.24, 0.025, 2, 0.01), metal); onSkin(g, panel, 0.42, -1.55, 0.006);
  for (let i = 0; i < 4; i++) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 0.01), dark); onSkin(g, v, 0.38 + i * 0.03, -1.55, 0.02); }
  const c = center(1), ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.22, 8), metal); ant.position.set(c.x + 0.07, c.y + 0.12, c.z - 0.02); ant.rotation.z = -0.35; g.add(ant);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), glow(T, 2.4)); bulb.position.set(c.x + 0.11, c.y + 0.225, c.z - 0.02); g.add(bulb); g.userData.blink = bulb;
}
/* tier: 0 común, 2 raro, 3 épico, 4 legendario, 7 ??? */
export function makeBanana(tier = 0) {
  const g = new THREE.Group(), { map, bump } = skinTextures();
  const skin = tier === 4 ? mat('skinG', () => STD({ color: 0xffd060, metalness: 1, roughness: 0.2, bumpMap: bump, bumpScale: 1 }))
    : tier === 7 ? mat('skinC', () => STD({ map, bumpMap: bump, bumpScale: 1, color: 0xf4f0d0, roughness: 0.45, metalness: 0.15 }))
      : mat('skin', () => STD({ map, bumpMap: bump, bumpScale: 1, roughness: 0.52 }));
  const body = new THREE.Mesh(bananaGeometry(), skin); body.castShadow = body.receiveShadow = true; g.add(body);
  stem(g, tier === 7);
  const ft = 0.71;
  if (tier === 7) { eye(g, ft, -0.34, 0x30ffe8, true); smile(g, ft - 0.1, 0x30ffe8, true); cyber(g); }
  else { eye(g, ft, -0.34, tier === 4 ? 0x3a2a08 : 0x1a1208); eye(g, ft, 0.34, tier === 4 ? 0x3a2a08 : 0x1a1208); smile(g, ft - 0.1, tier === 4 ? 0x6a3a10 : 0x5a1a14); }
  if (tier === 0) shorts(g, 0x2a5ad8);
  else if (tier === 2) { shorts(g, 0xff7a2a, 0xffffff); sunglasses(g, ft + 0.005); cap(g, 0x2a8ad8); }
  else if (tier === 3) { shorts(g, 0x1a3ab8); mask(g, ft); belt(g); cape(g, 0xd8202a); }
  else if (tier === 4) { shorts(g, 0x5a1a8a, 0xffcf4a); crown(g); cape(g, 0x6a1aa8, 0xf4f0e8); }
  else if (tier === 7) shorts(g, 0x15181e, 0x30ffe8);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
