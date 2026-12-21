/* =========================================================
   ECO — modelos de los objetos nuevos (dibujados por Bruno)
   Cada pieza es [geometría, matriz, color, material]. El material es una
   marca que lee el shader de los objetos: goma, plástico, cromo, metal,
   vidrio, pintura, fibra (madera o tela) y aleación. Los colores con
   GLW() brillan solos.
   Dispositivos (se apuntan con las dos manos): +z adelante, empuñadura en el origen.
   Herramientas (en una mano): +y sale de la mano hacia afuera.
   ========================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const TAG = { RUB: 10, PLA: 11, CHR: 12, MET: 13, GLS: 14, PNT: 15, FIBER: 16, ALLOY: 17 };
const { RUB, PLA, CHR, MET, GLS, PNT, FIBER, ALLOY } = TAG;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const mtx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
export const GLW = (hex, k = 2.2) => { const c = new THREE.Color(hex); return new THREE.Color(2 + c.r * k, 2 + c.g * k, 2 + c.b * k); };
const UPV = V(0, 1, 0);
const orient = (pos, dir, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(UPV, dir.clone().normalize()), V(sx, sy, sz));

/* ayudantes de modelado; base = matriz que se aplica a todo (para cartas en abanico) */
function kit(P, base = null) {
  const put = (geo, m, c, t) => P.push([geo, base ? (m ? base.clone().multiply(m) : base.clone()) : m, c, t]);
  const k = { put };
  k.RB = (x, y, z, sx, sy, sz, c, t = PLA, r = 0.01, rx = 0, ry = 0, rz = 0) => put(new RoundedBoxGeometry(sx, sy, sz, 2, Math.max(0.0008, Math.min(r, sx / 2 - 0.0005, sy / 2 - 0.0005, sz / 2 - 0.0005))), mtx(x, y, z, rx, ry, rz), c, t);
  k.BX = (x, y, z, sx, sy, sz, c, t = PLA, rx = 0, ry = 0, rz = 0) => put(new THREE.BoxGeometry(sx, sy, sz), mtx(x, y, z, rx, ry, rz), c, t);
  k.CY = (x, y, z, r, len, c, t = MET, seg = 18, r2) => put(new THREE.CylinderGeometry(r, r2 ?? r, len, seg), mtx(x, y, z), c, t);
  k.CZ = (x, y, z, rf, rb, len, c, t = MET, seg = 18) => put(new THREE.CylinderGeometry(rf, rb, len, seg), mtx(x, y, z, Math.PI / 2), c, t);
  k.SP = (x, y, z, r, c, t = PLA, sx = 1, sy = 1, sz = 1, w = 18, h = 12) => put(new THREE.SphereGeometry(r, w, h), mtx(x, y, z, 0, 0, 0, sx, sy, sz), c, t);
  k.TZ = (x, y, z, R, r, c, t = MET, seg = 28) => put(new THREE.TorusGeometry(R, r, 8, seg), mtx(x, y, z), c, t);
  k.TY = (x, y, z, R, r, c, t = MET, seg = 28) => put(new THREE.TorusGeometry(R, r, 8, seg), mtx(x, y, z, Math.PI / 2), c, t);
  k.SEG = (a, b, r, c, t = MET, seg = 8, r2) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(); put(new THREE.CylinderGeometry(r2 ?? r, r, L, seg), orient(a.clone().addScaledVector(d, 0.5), d), c, t); };
  k.CONE = (pos, dir, r, len, c, t = MET, seg = 12) => { const g = new THREE.ConeGeometry(r, len, seg); g.translate(0, len / 2, 0); put(g, orient(pos, dir), c, t); };
  k.TUBE = (pts, r, c, t = MET, seg = 40, rs = 8, closed = false) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, rs, closed), null, c, t);
  k.LATHE = (pts, m, c, t = MET, seg = 24) => put(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m, c, t);
  k.EXT = (shape, depth, m, c, t = MET, bevel = 0.004, bseg = 2) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bseg, curveSegments: 18 }); g.translate(0, 0, -depth / 2); put(g, m, c, t); };
  k.OCT = (x, y, z, r, c, t = GLS, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => put(new THREE.OctahedronGeometry(r, 0), mtx(x, y, z, rx, ry, rz, sx, sy, sz), c, t);
  return k;
}
/* empuñadura de pistola con guardamonte y gatillo (igual que los otros aparatos) */
function grip(k, z = -0.05, c = 0x1b1d21, y = 0) {
  k.RB(0, y - 0.088, z, 0.036, 0.14, 0.052, c, RUB, 0.014, 0.28);
  for (let i = 0; i < 3; i++) k.RB(0, y - 0.065 - i * 0.034, z + 0.03 + i * 0.01, 0.034, 0.012, 0.012, 0x2b3036, RUB, 0.005, 0.28);
  k.RB(0, y - 0.155, z - 0.018, 0.04, 0.012, 0.058, 0x2b3036, RUB, 0.005, 0.28);
  k.put(new THREE.TorusGeometry(0.028, 0.0045, 6, 14, Math.PI), mtx(0, y - 0.03, z + 0.06, 0, Math.PI / 2, Math.PI), 0x4a5058, MET);
  k.RB(0, y - 0.034, z + 0.05, 0.008, 0.032, 0.012, 0xd5dade, CHR, 0.004, 0.35);
}

/* ---------- dispositivos ---------- */
function tridente(k) {
  const y = -0.035, GOLD = 0xd8a640, GOLDD = 0xa8742a, SHAFT = 0x24403e, LEA = 0x3a2416, LEA2 = 0x543522, GEM = GLW(0x34e0d0, 1.0);
  k.CZ(0, y, 0.06, 0.0145, 0.0155, 1.08, SHAFT, ALLOY, 16);
  for (let i = 0; i < 14; i++) k.TZ(0, y, -0.4 + i * 0.07, 0.0153, 0.0012, 0x162a28, ALLOY, 16);
  k.CZ(0, y, -0.06, 0.018, 0.018, 0.3, LEA, RUB, 16);
  for (let i = 0; i < 13; i++) k.put(new THREE.TorusGeometry(0.0182, 0.0024, 5, 16), mtx(0, y, -0.2 + i * 0.023, 0.25, 0, 0), i % 2 ? LEA2 : LEA, RUB);
  for (const z of [-0.23, 0.11, 0.33, 0.56]) { k.CZ(0, y, z, 0.019, 0.019, 0.022, GOLD, ALLOY, 20); k.TZ(0, y, z - 0.012, 0.0185, 0.0025, GOLDD, ALLOY, 20); k.TZ(0, y, z + 0.012, 0.0185, 0.0025, GOLDD, ALLOY, 20); }
  k.CZ(0, y, -0.5, 0.019, 0.011, 0.04, GOLD, ALLOY, 16); k.SP(0, y, -0.525, 0.016, GOLD, ALLOY);
  k.CZ(0, y, 0.625, 0.024, 0.017, 0.05, GOLD, ALLOY, 20);
  k.SP(0, y, 0.665, 0.03, GOLD, ALLOY, 1, 0.85, 0.9);
  k.TUBE([V(-0.118, y, 0.738), V(-0.07, y, 0.69), V(0, y, 0.672), V(0.07, y, 0.69), V(0.118, y, 0.738)], 0.012, GOLD, ALLOY, 40, 10);
  k.put(new THREE.CylinderGeometry(0.0095, 0.013, 0.24, 4), mtx(0, y, 0.8, Math.PI / 2, 0, Math.PI / 4), GOLD, ALLOY);
  k.CONE(V(0, y, 0.915), V(0, 0, 1), 0.019, 0.095, GOLD, ALLOY, 4);
  for (const s of [-1, 1]) k.CONE(V(s * 0.012, y, 0.93), V(s * 0.55, 0, -1), 0.0075, 0.045, GOLDD, ALLOY, 4);
  for (const s of [-1, 1]) {
    k.TUBE([V(s * 0.118, y, 0.738), V(s * 0.132, y, 0.79), V(s * 0.124, y, 0.85), V(s * 0.108, y, 0.895)], 0.0098, GOLD, ALLOY, 30, 8);
    k.CONE(V(s * 0.107, y, 0.89), V(-s * 0.18, 0, 1), 0.016, 0.085, GOLD, ALLOY, 4);
    k.CONE(V(s * 0.126, y, 0.86), V(s * 0.5, 0, -1), 0.007, 0.045, GOLDD, ALLOY, 4);
    /* las piedras de los dientes (los circulitos del dibujo) */
    k.SP(s * 0.122, y, 0.768, 0.0115, GEM, GLS); k.TY(s * 0.122, y, 0.768, 0.0128, 0.0022, GOLDD, ALLOY, 16);
  }
  k.SP(0, y, 0.722, 0.013, GEM, GLS); k.TY(0, y, 0.722, 0.0142, 0.0024, GOLDD, ALLOY, 16);
  /* olas grabadas en el cuello */
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.SP(Math.cos(a) * 0.026, y + Math.sin(a) * 0.026, 0.61, 0.004, GOLDD, ALLOY, 1, 1, 1, 8, 6); }
}
function lanza(k) {
  const y = -0.035, ICE = 0x9fd4e8, DEEP = 0x2558c8, GRIP = 0x18284a, GOLD = 0xf2b83a;
  k.CZ(0, y, 0.09, 0.0148, 0.0158, 0.92, ICE, ALLOY, 18);
  const hel = []; for (let i = 0; i <= 120; i++) { const z = -0.33 + i * 0.0072, a = z * 60; hel.push(V(Math.cos(a) * 0.0158, y + Math.sin(a) * 0.0158, z)); }
  k.TUBE(hel, 0.0035, 0x163a8a, PNT, 240, 5);
  const rib = []; for (let i = 0; i <= 80; i++) { const z = 0.02 + i * 0.0055, a = z * 26 + 1, r = 0.034 + Math.sin(i / 80 * Math.PI) * 0.012; rib.push(V(Math.cos(a) * r, y + Math.sin(a) * r, z)); }
  k.TUBE(rib, 0.0055, GLW(0x4060ff, 0.85), PLA, 160, 6);
  k.CZ(0, y, -0.08, 0.0185, 0.0185, 0.24, GRIP, RUB, 16);
  for (let i = 0; i < 10; i++) k.TZ(0, y, -0.19 + i * 0.024, 0.019, 0.002, 0x0c1426, RUB, 16);
  k.CZ(0, y, 0.565, 0.022, 0.017, 0.04, ICE, ALLOY, 8);
  /* la punta: cristal azul de cuatro caras con la piedra naranja */
  k.put(new THREE.LatheGeometry([[0.0, 0], [0.024, 0.012], [0.036, 0.05], [0.03, 0.12], [0.012, 0.2], [0, 0.235]].map(([r, h]) => new THREE.Vector2(r, h)), 4), mtx(0, y, 0.58, Math.PI / 2, 0, 0, 1, 1, 0.36), DEEP, ALLOY);
  k.put(new THREE.LatheGeometry([[0.0, 0.03], [0.012, 0.06], [0.01, 0.15], [0, 0.2]].map(([r, h]) => new THREE.Vector2(r, h)), 4), mtx(0, y, 0.585, Math.PI / 2, 0, 0, 1, 1, 0.75), 0x9ad6ff, GLS);
  k.OCT(0, y, 0.64, 0.012, GLW(0xff8a2a, 1.3), GLS, 1, 1.3, 0.75);
  for (const s of [-1, 1]) k.CONE(V(s * 0.02, y, 0.59), V(s, 0, -0.6), 0.008, 0.032, ICE, ALLOY, 4);
  /* atrás: el ojo cósmico con anillos dorados y hebras naranjas */
  const zc = -0.43;
  k.CZ(0, y, -0.385, 0.026, 0.017, 0.035, GOLD, ALLOY, 20);
  k.SP(0, y, zc, 0.052, 0x040408, GLS, 1, 1, 1, 28, 20);
  k.TZ(0, y, zc - 0.045, 0.027, 0.0035, GLW(0xd8c8ff, 0.9), CHR, 28);
  k.put(new THREE.TorusGeometry(0.088, 0.0055, 8, 48), mtx(0, y, zc, 1.15, 0.35, 0), GLW(0xffc23a, 0.9), ALLOY);
  k.put(new THREE.TorusGeometry(0.104, 0.004, 8, 48), mtx(0, y, zc, 1.9, -0.5, 0.4), GLW(0xffd86a, 0.7), ALLOY);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, pts = [];
    for (let j = 0; j <= 10; j++) { const u = j / 10, r = 0.05 + u * 0.05, b = a + u * 1.6; pts.push(V(Math.cos(b) * r, y + Math.sin(b) * r, zc + 0.03 - u * 0.09 + Math.sin(u * 3) * 0.01)); }
    k.TUBE(pts, 0.0035, GLW(0xff7a24, 1.2), PLA, 20, 5);
  }
  for (let i = 0; i < 8; i++) { const a = i * 2.4, r = 0.07 + (i % 3) * 0.015; k.SP(Math.cos(a) * r, y + Math.sin(a) * r, zc + ((i % 4) - 1.5) * 0.02, 0.0035, GLW(0xffffff, 2), PLA, 1, 1, 1, 6, 4); }
}
function alterarealidades(k) {
  const OBS = 0x17141f, OBS2 = 0x241d33, VIO = GLW(0xb05cff, 1.5), VIO2 = GLW(0xd8a8ff, 2), M2 = 0x3a3444;
  k.CZ(0, 0.035, -0.01, 0.016, 0.018, 0.4, M2, ALLOY, 16);
  for (let i = 0; i < 6; i++) k.TZ(0, 0.035, -0.18 + i * 0.03, 0.0185, 0.0022, VIO, PLA, 16);
  k.CZ(0, 0.035, -0.22, 0.022, 0.016, 0.03, OBS, PNT, 6);
  k.RB(0, 0.06, 0.0, 0.024, 0.014, 0.22, OBS2, PNT, 0.004);
  grip(k, -0.04, 0x1a1622);
  /* los tres bloques del dibujo, apilados en escalón */
  k.RB(0, 0.035, 0.255, 0.105, 0.078, 0.11, OBS, PNT, 0.008);
  k.RB(-0.03, 0.062, 0.355, 0.074, 0.07, 0.085, OBS2, PNT, 0.007, 0, 0, 0.06);
  k.RB(0.038, 0.008, 0.365, 0.07, 0.066, 0.09, OBS, PNT, 0.007, 0, 0, -0.05);
  const edge = (x, yy, z, w, h) => { k.RB(x, yy + h / 2, z, w, 0.004, 0.004, VIO, PLA, 0.0015); k.RB(x, yy - h / 2, z, w, 0.004, 0.004, VIO, PLA, 0.0015); k.RB(x - w / 2, yy, z, 0.004, h, 0.004, VIO, PLA, 0.0015); k.RB(x + w / 2, yy, z, 0.004, h, 0.004, VIO, PLA, 0.0015); };
  edge(0, 0.035, 0.311, 0.1, 0.073); edge(-0.03, 0.062, 0.398, 0.07, 0.066); edge(0.038, 0.008, 0.411, 0.066, 0.062);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.RB(s * 0.053, 0.008 + i * 0.015, 0.255, 0.003, 0.004, 0.1, 0x08070c, PNT, 0.001, 0, 0, 0.5);
  k.OCT(0.004, 0.036, 0.33, 0.026, VIO2, GLS, 1, 1.4, 1, 0.3, 0.6, 0);
  k.CZ(0.0, 0.035, 0.425, 0.02, 0.026, 0.03, M2, ALLOY, 20); k.CZ(0, 0.035, 0.442, 0.019, 0.019, 0.004, GLW(0xf0d8ff, 2.4), GLS, 20); k.TZ(0, 0.035, 0.442, 0.024, 0.003, VIO, PLA, 24);
  for (let i = 0; i < 5; i++) { const a = i * 1.3; k.RB(Math.cos(a) * 0.075, 0.035 + Math.sin(a) * 0.07, 0.3 + (i % 3) * 0.035, 0.016, 0.016, 0.016, i % 2 ? OBS2 : VIO, i % 2 ? PNT : PLA, 0.002, a, a * 0.7, 0); }
}
function apagado(k) {
  const BODY = 0x1f2125, GREY = 0x3a3e46, RED = 0xd9232d, REDD = 0x8a1018, W = GLW(0xffffff, 1.3);
  k.RB(0, 0.008, 0.045, 0.064, 0.032, 0.21, BODY, PLA, 0.014);
  k.RB(0, -0.006, 0.045, 0.066, 0.008, 0.2, 0x141518, RUB, 0.004);
  for (const s of [-1, 1]) k.RB(s * 0.033, 0.006, 0.0, 0.006, 0.024, 0.11, 0x2a2c31, RUB, 0.003);
  /* el botón del dibujo: cuadrado con el círculo y el símbolo de apagado */
  k.RB(0, 0.026, -0.008, 0.056, 0.006, 0.056, GREY, PNT, 0.006);
  k.RB(0, 0.0295, -0.008, 0.05, 0.002, 0.05, 0x101114, RUB, 0.004);
  k.CY(0, 0.031, -0.008, 0.021, 0.008, RED, PLA, 32);
  k.CY(0, 0.0352, -0.008, 0.0195, 0.002, 0xe8414a, GLS, 32);
  k.put(new THREE.TorusGeometry(0.021, 0.0022, 6, 32), mtx(0, 0.031, -0.008, Math.PI / 2), REDD, PLA);
  const arc = []; for (let i = 0; i <= 24; i++) { const a = 0.75 + i / 24 * (Math.PI * 2 - 1.5); arc.push(V(Math.sin(a) * 0.0105, 0.0368, -0.008 + Math.cos(a) * 0.0105)); }
  k.TUBE(arc, 0.0016, W, PLA, 30, 5);
  k.RB(0, 0.0368, -0.0025, 0.0032, 0.002, 0.013, W, PLA, 0.001);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) k.RB((c - 1) * 0.017, 0.026, 0.045 + r * 0.02, 0.012, 0.005, 0.012, r === 0 && c === 1 ? 0xe8e8e8 : 0x4a4e56, PLA, 0.003);
  k.put(new THREE.TorusGeometry(0.012, 0.003, 6, 20), mtx(0, 0.026, 0.11, Math.PI / 2), 0x5a5e66, PLA);
  k.RB(0, 0.012, 0.149, 0.042, 0.02, 0.006, 0x3a0608, GLS, 0.003);
  k.SP(0, 0.012, 0.152, 0.004, GLW(0xff2020, 1.6), PLA);
  k.SP(0.022, 0.027, 0.02, 0.0028, GLW(0xff3030, 2), PLA);
  k.put(new THREE.TorusGeometry(0.012, 0.0025, 6, 16), mtx(0, 0.008, -0.068, 0, Math.PI / 2, 0), 0x2a2a2a, RUB);
}
function oscurecedor(k) {
  const y = -0.03, DM = 0x26232c, BLK = 0x0c0b10, SIL = 0x8a8694, VIO = GLW(0x7a2aff, 1.1);
  k.CZ(0, y, -0.06, 0.017, 0.02, 0.52, DM, ALLOY, 16);
  for (let s = 0; s < 2; s++) { const pts = []; for (let i = 0; i <= 90; i++) { const z = -0.3 + i * 0.0048, a = z * 38 + s * Math.PI; pts.push(V(Math.cos(a) * 0.0195, y + Math.sin(a) * 0.0195, z)); } k.TUBE(pts, 0.0042, s ? BLK : SIL, s ? RUB : MET, 180, 5); }
  for (let i = 0; i < 5; i++) {
    const z = -0.24 + i * 0.075;
    for (const sx of [-1, 1]) {
      k.put(new THREE.SphereGeometry(0.014, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mtx(sx * 0.022, y, z, 0, 0, -sx * Math.PI / 2), 0x34303c, MET);
      k.RB(sx * 0.03, y + 0.018, z + 0.035, 0.005, 0.03, 0.05, BLK, PNT, 0.002, 0.5, 0, 0);
      k.RB(sx * 0.03, y - 0.018, z + 0.035, 0.005, 0.03, 0.05, BLK, PNT, 0.002, -0.5, 0, 0);
    }
  }
  k.CZ(0, y, -0.335, 0.024, 0.018, 0.03, SIL, ALLOY, 16);
  k.LATHE([[0.02, 0], [0.032, 0.03], [0.06, 0.06], [0.07, 0.07]], mtx(0, y, 0.2, Math.PI / 2), DM, ALLOY, 24);
  /* la cabeza: aro, coronas de púas en capas y el centro oscuro (el rectángulo negro del dibujo) */
  const hz = 0.29;
  k.TZ(0, y, hz, 0.118, 0.019, 0x2a2730, ALLOY, 48);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.CONE(V(Math.cos(a) * 0.13, y + Math.sin(a) * 0.13, hz), V(Math.cos(a), Math.sin(a), 0.15), 0.009, 0.03, 0x1a1820, ALLOY, 5); }
  const star = (n, R, r, rot = 0) => { const s = new THREE.Shape(); for (let i = 0; i <= n * 2; i++) { const a = rot + i / (n * 2) * Math.PI * 2, rr = i % 2 ? r * (0.9 + 0.2 * Math.sin(i * 7.1)) : R; const x = Math.cos(a) * rr, yy = Math.sin(a) * rr; if (i) s.lineTo(x, yy); else s.moveTo(x, yy); } return s; };
  k.EXT(star(16, 0.1, 0.078), 0.01, mtx(0, y, hz + 0.004), 0x2c1440, PNT, 0.002, 1);
  k.EXT(star(12, 0.074, 0.054, 0.2), 0.012, mtx(0, y, hz + 0.012), 0x1a0c28, PNT, 0.002, 1);
  k.EXT(star(9, 0.052, 0.036, 0.5), 0.012, mtx(0, y, hz + 0.02), VIO, PLA, 0.0015, 1);
  k.CZ(0, y, hz + 0.028, 0.032, 0.032, 0.008, BLK, GLS, 32);
  k.RB(0, y, hz + 0.034, 0.016, 0.034, 0.004, 0x000000, GLS, 0.002);
  k.TZ(0, y, hz + 0.033, 0.033, 0.0025, GLW(0xb06cff, 1.8), PLA, 32);
  k.SP(0, y, hz - 0.012, 0.09, DM, ALLOY, 1, 1, 0.3, 28, 12);
}
function bolaFuegoNucleo(k, cx, cy, cz, s = 1) {
  k.SP(cx, cy, cz, 0.045 * s, GLW(0xfff0b0, 2.6), PLA, 1, 1, 1, 20, 14);
  const N = 34;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, th = Math.acos(1 - 2 * u), ph = i * 2.39996;
    const d = V(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)), L = (0.03 + ((i * 7) % 5) * 0.009) * s;
    const col = L > 0.058 * s ? GLW(0xff4a12, 1.2) : L > 0.045 * s ? GLW(0xff8a1a, 1.5) : GLW(0xffc23a, 1.9);
    k.CONE(V(cx, cy, cz).addScaledVector(d, 0.036 * s), d, 0.018 * s, L, col, PLA, 6);
  }
  k.put(new THREE.TorusGeometry(0.062 * s, 0.004 * s, 6, 36), mtx(cx, cy, cz, 0.6, 0.4, 0), GLW(0xffb030, 1.5), PLA);
}
function bolafuego(k) {
  const IRON = 0x2a2420, IRON2 = 0x3c322b, EMB = GLW(0xff4a10, 0.9);
  grip(k, -0.05, 0x231c18);
  k.RB(0, 0.025, 0.02, 0.054, 0.056, 0.17, IRON, MET, 0.012);
  for (let i = 0; i < 4; i++) k.TZ(0, 0.025, 0.04 + i * 0.022, 0.034, 0.0045, IRON2, MET, 20);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.RB(s * 0.0275, 0.025, -0.02 + i * 0.03, 0.002, 0.03, 0.012, EMB, PLA, 0.001);
  k.RB(0, 0.057, 0.01, 0.02, 0.01, 0.1, IRON2, MET, 0.003);
  const zc = 0.205, yc = 0.025;
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2 + Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    k.TUBE([V(ca * 0.026, yc + sa * 0.026, 0.1), V(ca * 0.07, yc + sa * 0.07, 0.15), V(ca * 0.082, yc + sa * 0.082, 0.21), V(ca * 0.055, yc + sa * 0.055, 0.262)], 0.0065, IRON2, MET, 20, 6);
    k.CONE(V(ca * 0.055, yc + sa * 0.055, 0.262), V(-ca, -sa, 0.6), 0.007, 0.025, GLW(0xff6a20, 1), MET, 6);
  }
  bolaFuegoNucleo(k, 0, yc, zc, 1);
}

/* ---------- herramientas (en una mano) ---------- */
export function heliceHub(k, y0 = 0.06, s = 1) {
  k.SP(0, y0, 0, 0.034 * s, 0xffcf3a, PLA, 1, 0.9, 1, 24, 16);
  for (const sx of [-1, 1]) { k.SP(sx * 0.012 * s, y0 + 0.008 * s, 0.027 * s, 0.0078 * s, 0xffffff, GLS, 1, 1, 0.55); k.SP(sx * 0.012 * s, y0 + 0.008 * s, 0.0318 * s, 0.0039 * s, 0x111111, GLS); }
  k.put(new THREE.TorusGeometry(0.0055 * s, 0.0017 * s, 6, 14), mtx(0, y0 - 0.009 * s, 0.031 * s), 0x3a0a0a, PLA);
  k.TY(0, y0 - 0.03 * s, 0, 0.022 * s, 0.004 * s, 0x9aa0a8, ALLOY, 20);
}
export function heliceBlades(k, y0 = 0.06, s = 1) {
  for (const [dx, dz, L] of [[1, 0, 0.17], [-1, 0, 0.17], [0, 1, 0.11], [0, -1, 0.11]]) {
    const a = Math.atan2(dx, dz), ln = L * s, r0 = 0.03 * s;
    k.put(new THREE.SphereGeometry(1, 22, 10), mtx(dx * (r0 + ln / 2), y0, dz * (r0 + ln / 2), 0, a, 0.25, 0.027 * s, 0.006 * s, ln / 2), 0xeef1f4, PLA);
    k.put(new THREE.SphereGeometry(1, 14, 8), mtx(dx * (r0 + ln * 0.9), y0 + 0.001, dz * (r0 + ln * 0.9), 0, a, 0.25, 0.022 * s, 0.0068 * s, ln * 0.1), 0xe8403a, PNT);
  }
}
function ventilador(k) {
  k.CY(0, -0.07, 0, 0.012, 0.13, 0x2e3138, RUB, 16);
  for (let i = 0; i < 6; i++) k.TY(0, -0.12 + i * 0.016, 0, 0.0128, 0.0018, 0x1a1c20, RUB, 16);
  k.CY(0, 0.005, 0, 0.02, 0.03, 0x9aa0a8, ALLOY, 20, 0.016);
  k.CY(0, 0.028, 0, 0.006, 0.02, 0xc9ced4, CHR, 10);
  heliceHub(k, 0.06, 1); heliceBlades(k, 0.06, 1);
}
function superpuno(k) {
  const RED = 0xc81e28, RED2 = 0x9a1520, CH = 0xd8dde2, GLO = GLW(0x8fe3ff, 1.4);
  k.CY(0, -0.035, 0, 0.056, 0.075, RED2, PNT, 28, 0.06);
  k.TY(0, -0.072, 0, 0.058, 0.006, CH, CHR, 28); k.TY(0, 0.0, 0, 0.056, 0.005, CH, CHR, 28);
  k.TY(0, -0.036, 0, 0.0595, 0.0035, GLO, PLA, 28);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.SP(Math.cos(a) * 0.057, -0.058, Math.sin(a) * 0.057, 0.0035, CH, CHR, 1, 1, 1, 8, 6); }
  k.RB(0, 0.055, -0.004, 0.112, 0.085, 0.082, RED, PNT, 0.022);
  k.RB(0, 0.06, -0.044, 0.08, 0.06, 0.008, CH, CHR, 0.004);
  k.RB(0, 0.06, -0.049, 0.05, 0.03, 0.003, GLO, PLA, 0.002);
  for (let i = 0; i < 4; i++) {
    const x = -0.0405 + i * 0.027;
    k.RB(x, 0.103, 0.006, 0.026, 0.034, 0.075, RED, PNT, 0.011);
    k.RB(x, 0.086, 0.046, 0.024, 0.04, 0.032, RED2, PNT, 0.01);
    k.RB(x, 0.119, 0.002, 0.024, 0.011, 0.052, CH, CHR, 0.004);
    k.SP(x, 0.126, -0.012, 0.0045, CH, CHR, 1, 1, 1, 8, 6);
  }
  k.RB(0.062, 0.058, 0.032, 0.03, 0.068, 0.034, RED, PNT, 0.012, 0, 0, -0.35);
  k.RB(0.03, 0.078, 0.055, 0.05, 0.026, 0.026, RED2, PNT, 0.01, 0, 0, -1.2);
}
/* cartas españolas: espada, basto, oro y copa */
export const PALOS = ['espada', 'basto', 'oro', 'copa'];
export const PALO_COL = { espada: 0x2a5ad8, basto: 0x2f8a3a, oro: 0xd8a020, copa: 0xd8303a };
function cartaPartes(P, base, palo) {
  const k = kit(P, base);
  k.RB(0, 0, 0, 0.1, 0.152, 0.003, 0xf6f1e4, PLA, 0.0012);
  k.RB(0, 0, -0.0012, 0.096, 0.148, 0.0012, 0x24409a, PNT, 0.0005);
  for (let i = 0; i < 3; i++) k.BX(0, -0.05 + i * 0.05, -0.0019, 0.085, 0.004, 0.0004, 0xc8d0f0, PNT);
  const c = PALO_COL[palo], gaps = { oro: 0, copa: 1, espada: 2, basto: 3 }[palo];
  /* el marco con cortes, como en la baraja de verdad */
  k.BX(0, 0.068, 0.0017, 0.086, 0.002, 0.0004, c, PNT); k.BX(0, -0.068, 0.0017, 0.086, 0.002, 0.0004, c, PNT);
  for (const sx of [-1, 1]) for (let j = 0; j <= gaps; j++) { const h = 0.13 / (gaps + 1) - (gaps ? 0.006 : 0); k.BX(sx * 0.043, -0.065 + (j + 0.5) * 0.13 / (gaps + 1), 0.0017, 0.002, h, 0.0004, c, PNT); }
  k.BX(-0.036, 0.06, 0.0018, 0.01, 0.01, 0.0005, c, PNT); k.BX(0.036, -0.06, 0.0018, 0.01, 0.01, 0.0005, c, PNT);
  const z = 0.0022;
  if (palo === 'espada') {
    k.BX(0, 0.012, z, 0.009, 0.08, 0.0015, 0xc8d0d8, CHR); k.CONE(V(0, 0.052, z), V(0, 1, 0), 0.0045, 0.014, 0xc8d0d8, CHR, 4);
    k.BX(0, -0.03, z, 0.04, 0.006, 0.002, 0xd8a020, ALLOY); k.BX(0, -0.042, z, 0.008, 0.018, 0.002, 0x2a5ad8, PNT); k.SP(0, -0.053, z, 0.005, 0xd8a020, ALLOY);
  } else if (palo === 'basto') {
    k.put(new THREE.CylinderGeometry(0.009, 0.016, 0.1, 10), mtx(0, 0, z + 0.004, 0, 0, 0.25, 1, 1, 0.35), 0x3f7a2a, FIBER);
    for (let i = 0; i < 3; i++) k.SP(-0.004 + i * 0.004, -0.02 + i * 0.022, z + 0.006, 0.004, 0x6b4a20, FIBER, 1, 1, 0.5);
  } else if (palo === 'oro') {
    k.CZ(0, 0, z, 0.028, 0.028, 0.002, 0xe8b830, ALLOY, 28); k.TZ(0, 0, z + 0.0012, 0.022, 0.0016, 0xb07a18, ALLOY, 28); k.SP(0, 0, z + 0.001, 0.008, 0xff8a20, PLA, 1, 1, 0.3);
  } else {
    k.LATHE([[0.0, -0.04], [0.016, -0.04], [0.006, -0.032], [0.004, -0.005], [0.01, 0.0], [0.022, 0.02], [0.024, 0.035]], mtx(0, 0, z, 0, 0, 0, 1, 1, 0.25), 0xd8a020, ALLOY, 16);
    k.BX(0, 0.033, z + 0.002, 0.04, 0.006, 0.001, 0xd8303a, PNT);
  }
}
function cartas(k, P) {
  const mano = ['espada', 'oro', 'basto', 'espada', 'copa'];
  mano.forEach((palo, i) => {
    const a = (i - 2) * 0.24, base = new THREE.Matrix4().makeTranslation(0, 0.02, 0.004 * (i - 2)).multiply(new THREE.Matrix4().makeRotationZ(-a)).multiply(new THREE.Matrix4().makeTranslation(0, 0.07, 0));
    cartaPartes(P, base, palo);
  });
}
function bombilla(k) {
  const BR = 0xc9a24e, BR2 = 0xa8822e;
  k.CY(0, -0.018, 0, 0.016, 0.03, BR, ALLOY, 24);
  for (let i = 0; i < 5; i++) k.TY(0, -0.031 + i * 0.006, 0, 0.0168, 0.0018, BR2, ALLOY, 24);
  k.CY(0, -0.037, 0, 0.011, 0.006, 0x1a1a1a, RUB, 16); k.SP(0, -0.041, 0, 0.006, BR, ALLOY);
  k.CY(0, 0.001, 0, 0.0135, 0.008, 0xe8e0d0, PLA, 20);
  k.CY(0, 0.02, 0, 0.004, 0.03, 0xd8d0c0, GLS, 10);
  for (const s of [-1, 1]) k.SEG(V(s * 0.003, 0.03, 0), V(s * 0.012, 0.07, 0), 0.0011, 0x9a9a9a, CHR, 5);
  for (const s of [-1, 1]) { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; pts.push(V(s * 0.016 + Math.sin(a) * 0.006, 0.098 + Math.cos(a) * 0.028, 0)); } k.TUBE(pts, 0.0014, GLW(0xffb84a, 2.4), PLA, 48, 5, true); }
}
function burbuja(k) {
  const PINK = 0xff5fae, TEAL = 0x2ccfc0;
  k.CY(0, 0.0, 0, 0.0065, 0.33, PINK, PLA, 12);
  k.SP(0, -0.17, 0, 0.012, PINK, PLA);
  for (let i = 0; i < 6; i++) k.TY(0, -0.14 + i * 0.012, 0, 0.0075, 0.0016, 0xff9ad0, PLA, 12);
  k.TZ(0, 0.215, 0, 0.048, 0.0055, TEAL, PLA, 40);
  k.CY(0, 0.17, 0, 0.007, 0.012, TEAL, PLA, 10);
}
function red(k) {
  const WOOD = 0x8a5a32, AL = 0xb8bcc2, CORD = 0x3a3a34;
  k.CY(0, 0.17, 0, 0.0115, 0.74, WOOD, FIBER, 14);
  k.CY(0, -0.2, 0, 0.0135, 0.025, 0x1c1c1c, RUB, 14);
  for (let i = 0; i < 8; i++) k.TY(0, -0.15 + i * 0.012, 0, 0.0122, 0.0016, 0x2a2a2a, RUB, 12);
  k.CY(0, 0.545, 0, 0.012, 0.03, AL, ALLOY, 12);
  const cy = 0.69, R = 0.15, rings = 6, lines = 14, by = [];
  k.TZ(0, cy, 0, R, 0.0062, AL, ALLOY, 48);
  for (let j = 0; j < lines; j++) by.push([]);
  for (let r = 0; r <= rings; r++) {
    const u = r / rings, rr = R * (1 - Math.pow(u, 1.7) * 0.92), d = u * 0.34, droop = u * u * 0.07, ring = [];
    for (let j = 0; j < lines; j++) { const a = j / lines * Math.PI * 2, p = V(Math.cos(a) * rr, cy - droop + Math.sin(a) * rr, d); ring.push(p); by[j].push(p); }
    if (r > 0) k.TUBE(ring, 0.0013, CORD, FIBER, 42, 4, true);
  }
  for (const L of by) k.TUBE(L, 0.0013, CORD, FIBER, 24, 4);
}
function doblefilo(k) {
  const WOOD = 0x5c2a1a, WOOD2 = 0x47200f, STEEL = 0xaab1b8, DARK = 0x60666e, GEM = 0x7fa0ff, RUNE = GLW(0x8fe3ff, 1.5);
  k.CY(0, 0.14, 0, 0.0165, 0.8, WOOD, FIBER, 14, 0.0175);
  for (let i = 0; i < 12; i++) k.TY(0, -0.2 + i * 0.012, 0, 0.0178, 0.0022, WOOD2, FIBER, 12);
  k.CY(0, -0.275, 0, 0.022, 0.03, WOOD2, FIBER, 16); k.TZ(0, -0.3, 0, 0.016, 0.0055, WOOD, FIBER, 20);
  for (const yy of [0.43, 0.22, 0.0]) { k.OCT(0, yy, 0.016, 0.013, GEM, GLS, 1, 1.5, 0.55); k.OCT(0, yy, -0.016, 0.013, GEM, GLS, 1, 1.5, 0.55); }
  k.RB(0, 0.575, 0, 0.05, 0.075, 0.046, DARK, ALLOY, 0.008);
  k.CONE(V(0, 0.61, 0), V(0, 1, 0), 0.016, 0.04, DARK, ALLOY, 8);
  /* dos hojas en media luna que se juntan arriba en forma de corazón, con runas en zigzag */
  const blade = (s) => {
    const sh = new THREE.Shape();
    sh.moveTo(s * 0.022, 0.6);
    sh.bezierCurveTo(s * 0.06, 0.70, s * 0.2, 0.745, s * 0.27, 0.665);
    sh.bezierCurveTo(s * 0.33, 0.58, s * 0.31, 0.44, s * 0.25, 0.34);
    sh.bezierCurveTo(s * 0.25, 0.42, s * 0.22, 0.52, s * 0.15, 0.575);
    sh.bezierCurveTo(s * 0.1, 0.6, s * 0.06, 0.6, s * 0.022, 0.56);
    sh.closePath();
    return sh;
  };
  for (const s of [-1, 1]) {
    k.EXT(blade(s), 0.014, null, STEEL, ALLOY, 0.006, 2);
    for (const fz of [-1, 1]) { const pts = []; for (let i = 0; i <= 8; i++) { const u = i / 8; pts.push(V(s * (0.07 + u * 0.18), 0.665 - u * 0.2 + (i % 2 ? 0.025 : -0.015), fz * 0.0138)); } k.TUBE(pts, 0.0022, RUNE, PLA, 40, 4); }
  }
  k.CY(0, 0.6, 0, 0.026, 0.05, DARK, ALLOY, 16); k.TY(0, 0.585, 0, 0.026, 0.004, 0xd8b060, ALLOY, 16); k.TY(0, 0.615, 0, 0.026, 0.004, 0xd8b060, ALLOY, 16);
}
function pincel(k) {
  const WOOD = 0xc8904e, FER = 0xd4b45a, BR = 0x16130f;
  k.LATHE([[0, -0.205], [0.009, -0.203], [0.015, -0.19], [0.0165, -0.16], [0.0145, -0.06], [0.0118, 0.06], [0.0112, 0.12]], null, WOOD, FIBER, 20);
  k.put(new THREE.CylinderGeometry(0.0062, 0.0062, 0.034, 14), mtx(0, -0.178, 0, Math.PI / 2), 0x1a0f08, RUB);
  k.TZ(0, -0.178, 0.0165, 0.0066, 0.0013, 0x8a6030, FIBER, 14); k.TZ(0, -0.178, -0.0165, 0.0066, 0.0013, 0x8a6030, FIBER, 14);
  k.TY(0, 0.0, 0, 0.0138, 0.0016, GLW(0xf9ab2a, 0.9), PLA, 20);
  k.LATHE([[0.0112, 0.115], [0.0132, 0.13], [0.015, 0.165], [0.0165, 0.205]], null, FER, ALLOY, 24);
  for (const yy of [0.125, 0.138]) k.TY(0, yy, 0, 0.0136, 0.0012, 0x8a7030, ALLOY, 20);
  k.RB(0, 0.205, 0, 0.036, 0.012, 0.016, FER, ALLOY, 0.004);
  k.RB(0, 0.255, 0, 0.034, 0.1, 0.013, BR, FIBER, 0.005);
  for (let i = 0; i < 16; i++) { const x = -0.016 + i * 0.0021 + Math.sin(i * 3.7) * 0.001; k.BX(x, 0.258 + Math.sin(i * 1.9) * 0.004, (i % 3 - 1) * 0.004, 0.0016, 0.1, 0.0016, 0x221d16, FIBER); }
  k.RB(0, 0.3, 0, 0.033, 0.016, 0.0125, GLW(0xff4fd8, 0.6), PNT, 0.004);
}

/* ---------- registro ---------- */
const DEV_FN = { tridente, lanza, alterarealidades, apagado, oscurecedor, bolafuego };
const TOOL_FN = { ventilador, superpuno, cartas, bombilla, escudo: burbuja, red, doblefilo, pincel };
export const NUEVOS_DEV = new Set(Object.keys(DEV_FN));
export const NUEVOS_TOOL = new Set(Object.keys(TOOL_FN));
/* punta de cada aparato (para los efectos) y distancia de la mano de apoyo (menos de 0,2 = una mano) */
export const NUEVOS_TIP = { tridente: [0, -0.035, 1.0], lanza: [0, -0.035, 0.81], alterarealidades: [0, 0.035, 0.45], apagado: [0, 0.012, 0.155], oscurecedor: [0, -0.03, 0.33], bolafuego: [0, 0.025, 0.27] };
export const NUEVOS_HOLD = { tridente: 0.42, lanza: 0.4, alterarealidades: 0.26, apagado: 0.1, oscurecedor: 0.3, bolafuego: 0.1 };
export function nuevasPartes(t) {
  const P = [], k = kit(P);
  if (DEV_FN[t]) DEV_FN[t](k, P); else if (TOOL_FN[t]) TOOL_FN[t](k, P);
  return P;
}
export function cartaSueltaPartes(palo) { const P = []; cartaPartes(P, null, palo); return P; }
export function bolaPartes(s = 3) { const P = [], k = kit(P); bolaFuegoNucleo(k, 0, 0, 0, s); return P; }
export function helicePartes(s = 2.2) { const A = [], B = []; heliceHub(kit(A), 0, s); heliceBlades(kit(B), 0, s); return { hub: A, blades: B }; }
/* red que vuela (cuadrada, con pesas en las puntas) y red que atrapa (cúpula) */
export function redVolandoPartes() {
  const P = [], k = kit(P), N = 7, S = 1.5, CORD = 0x3a3a34;
  for (let i = 0; i <= N; i++) { const u = -S / 2 + i * S / N; k.BX(u, 0, 0, 0.018, 0.018, S, CORD, FIBER); k.BX(0, 0, u, S, 0.018, 0.018, CORD, FIBER); }
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.SP(x * S / 2, 0, z * S / 2, 0.05, 0x55595e, MET);
  return P;
}
export function redJaulaPartes() {
  const P = [], k = kit(P), CORD = 0x3a3a34, R = 0.95;
  for (let j = 0; j < 12; j++) { const a = j / 12 * Math.PI * 2, pts = []; for (let i = 0; i <= 12; i++) { const th = i / 12 * Math.PI * 0.55; pts.push(V(Math.cos(a) * Math.sin(th) * R, 2.05 - (1 - Math.cos(th)) * 2.0 - 0.05, Math.sin(a) * Math.sin(th) * R)); } k.TUBE(pts, 0.012, CORD, FIBER, 18, 4); }
  for (let i = 1; i <= 5; i++) { const th = i / 5 * Math.PI * 0.55, r = Math.sin(th) * R, yy = 2.05 - (1 - Math.cos(th)) * 2.0 - 0.05, pts = []; for (let j = 0; j < 20; j++) { const a = j / 20 * Math.PI * 2; pts.push(V(Math.cos(a) * r, yy, Math.sin(a) * r)); } k.TUBE(pts, 0.012, CORD, FIBER, 30, 4, true); }
  for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2, th = Math.PI * 0.55; k.SP(Math.cos(a) * Math.sin(th) * R, 2.05 - (1 - Math.cos(th)) * 2.0 - 0.05, Math.sin(a) * Math.sin(th) * R, 0.045, 0x55595e, MET); }
  return P;
}
/* vidrio de la bombilla y película de la burbuja (van aparte, transparentes) */
export function vidrioPartes(t) {
  if (t === 'bombilla') return { kind: 'glass', parts: [[new THREE.LatheGeometry([[0.0125, 0.0], [0.013, 0.022], [0.024, 0.042], [0.04, 0.065], [0.048, 0.09], [0.047, 0.112], [0.038, 0.132], [0.022, 0.145], [0, 0.149]].map(([r, y]) => new THREE.Vector2(r, y)), 32), null]] };
  if (t === 'escudo') return { kind: 'bubble', parts: [[new THREE.CircleGeometry(0.046, 32), mtx(0, 0.215, 0)], [new THREE.SphereGeometry(0.095, 32, 20), mtx(0.1, 0.19, 0, 0, 0, -0.3, 0.85, 1.35, 0.85)]] };
  return null;
}
