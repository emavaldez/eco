/* Terreno de la isla: funciones de altura y mezcla de suelos (compartido por juego y gráficos) */
/* dos mundos: la isla grande (battle royale, carrera, tesoro, lava) y la ciudad (escondite) */
export let WORLD_KIND = 'isla';
export let ISLAND_R = 520, WORLD = 1440;
/* la mini isla, al noreste, cruzando un brazo de mar */
export let MINI = { x: 430, z: 440, r: 86 };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const S = 1.55;
const ISLA_POIS = [
  { n: 'Villa Mate', x: -125 * S, z: -95 * S, r: 36, town: true },
  { n: 'Puerto Viento', x: 190 * S, z: -150 * S, r: 28, town: true },
  { n: 'Mina Cóndor', x: 100 * S, z: -10 * S, r: 24 },
  { n: 'La Feria', x: -15 * S, z: 95 * S, r: 32, town: true },
  { n: 'Barrio Ñandú', x: -225 * S, z: 55 * S, r: 28, town: true },
  { n: 'Faro Sur', x: 50 * S, z: 245 * S, r: 20 },
  { n: 'Pampa Rota', x: -35 * S, z: -230 * S, r: 26 },
  { n: 'Estancia Vieja', x: 215 * S, z: 70 * S, r: 26 },
  { n: 'Laguna Azul', x: -165 * S, z: 175 * S, r: 22 },
  { n: 'Mirador Cóndor', x: 35 * S, z: -80 * S, r: 14, peak: true },
  { n: 'Fábrica Vieja', x: 110 * S, z: -130 * S, r: 24 },
  { n: 'Bosque Arrayán', x: -230 * S, z: -100 * S, r: 22 },
  { n: 'Villa Pehuén', x: 150 * S, z: 200 * S, r: 26, town: true },
  { n: 'La Mansión', x: 10, z: 6, r: 40, mansion: true },
  { n: 'Fortaleza', x: -150, z: -300, r: 30, fort: true },
  { n: 'Granja Los Álamos', x: 420, z: -60, r: 30, farm: true },
  { n: 'Villa Ombú', x: -125, z: 30, r: 30, town: true },
  { n: 'Puerto Sauce', x: -415, z: -15, r: 28, town: true },
  { n: 'Cantera Gris', x: 185, z: 175, r: 24 },
  { n: 'Villa Caldén', x: -130, z: 420, r: 28, town: true },
  { n: 'Puerto Norte', x: 95, z: -425, r: 28, town: true },
  { n: 'Isla Perdida', x: MINI.x, z: MINI.z, r: 26, island: true },
];
const ISLA_LINKS = [[0, 6], [0, 11], [0, 4], [0, 3], [3, 4], [3, 8], [3, 5], [3, 2], [2, 7], [2, 10], [10, 1], [7, 12], [12, 5], [6, 10], [2, 9], [13, 3], [13, 9], [13, 2],
  [14, 6], [14, 0], [15, 7], [15, 1], [16, 13], [16, 0], [16, 4], [17, 4], [17, 11], [18, 12], [18, 7], [18, 13], [19, 8], [19, 5], [20, 6], [20, 10]];
const mkPaths = (POIS, LINKS) => LINKS.map(([a, b]) => {
  const A = POIS[a], B = POIS[b], L = Math.hypot(B.x - A.x, B.z - A.z), k = A.mansion ? (A.r - 4) / L : 0;
  return { ax: A.x + (B.x - A.x) * k, az: A.z + (B.z - A.z) * k, bx: B.x, bz: B.z, main: !!(A.town && B.town) };
});
const ISLA_HILLS = [
  { x: 35 * S, z: -80 * S, h: 26, s: 4200 * S * S },
  { x: -170 * S, z: -15 * S, h: 15, s: 2400 * S * S },
  { x: 180 * S, z: 130 * S, h: 13, s: 2000 * S * S },
  { x: -60 * S, z: -150 * S, h: 10, s: 1600 * S * S },
  { x: -150, z: -300, h: 14, s: 2600 },
  { x: 300, z: 330, h: 9, s: 2400 },
  { x: -300, z: 260, h: 8, s: 3000 },
];
const ISLA_LAKE = { x: -90 * S, z: 215 * S, r: 48 };
export let POIS = ISLA_POIS, HILLS = ISLA_HILLS, LAKE = ISLA_LAKE, PATHS = mkPaths(ISLA_POIS, ISLA_LINKS);
/* la ciudad: una isla chata con barrios para esconderse */
export const CITY = { N: 9, BS: 34, ST: 12 };
CITY.P = CITY.BS + CITY.ST; CITY.E = (CITY.N * CITY.P) / 2;
const CITY_POIS = [
  { n: 'Centro', x: 0, z: 0, r: 20 }, { n: 'Barrio Norte', x: 0, z: -150, r: 20 }, { n: 'Barrio Sur', x: 0, z: 150, r: 20 },
  { n: 'Zona Industrial', x: 150, z: -110, r: 20 }, { n: 'El Puerto', x: -160, z: 120, r: 20 }, { n: 'Parque Grande', x: -120, z: -120, r: 20 },
  { n: 'Barrio Alto', x: 160, z: 110, r: 20 }, { n: 'Plaza Mayor', x: -150, z: 10, r: 20 }, { n: 'Mercado', x: 150, z: 0, r: 20 },
];
export function setWorld(kind) {
  WORLD_KIND = kind;
  if (kind === 'ciudad') { ISLAND_R = 300; WORLD = 760; MINI = { x: 9999, z: 9999, r: 1 }; POIS = CITY_POIS; HILLS = []; LAKE = null; PATHS = []; }
  else { ISLAND_R = 520; WORLD = 1440; MINI = { x: 430, z: 440, r: 86 }; POIS = ISLA_POIS; HILLS = ISLA_HILLS; LAKE = ISLA_LAKE; PATHS = mkPaths(ISLA_POIS, ISLA_LINKS); }
  for (const p of POIS) p.h = WORLD_KIND === 'ciudad' ? 4 : Math.max(baseH(p.x, p.z), 3.5);
}

function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
export function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export const fbm2 = (x, z) => 0.5 * vnoise(x, z) + 0.25 * vnoise(x * 2.03, z * 2.03) + 0.125 * vnoise(x * 4.1, z * 4.1) + 0.0625 * vnoise(x * 8.3, z * 8.3);

export function baseH(x, z) {
  const d = Math.hypot(x, z) / ISLAND_R;
  if (WORLD_KIND === 'ciudad') {
    const sq = Math.max(Math.abs(x), Math.abs(z)) / (CITY.E + 34), rr = Math.max(sq, d * 0.92);
    return lerp(4 + (fbm2(x * 0.02, z * 0.02) - 0.47) * 0.4 * smooth(0.95, 1.0, rr), -7, smooth(1.0, 1.16, rr + (fbm2(x * 0.012 + 7, z * 0.012) - 0.47) * 0.08));
  }
  let h = 5 + 4.2 * Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.0105 - 0.7) + 2.3 * Math.sin(x * 0.027 + z * 0.023) + 1.3 * Math.cos(z * 0.037 - x * 0.016);
  h += (fbm2(x * 0.028, z * 0.028) - 0.47) * 3.4 + (fbm2(x * 0.09, z * 0.09) - 0.47) * 0.8;
  for (const m of HILLS) h += m.h * Math.exp(-((x - m.x) ** 2 + (z - m.z) ** 2) / m.s);
  if (LAKE) { const dl = Math.hypot(x - LAKE.x, z - LAKE.z) + (vnoise(x * 0.05, z * 0.05) - 0.5) * 14; h = lerp(h, -2.4, 1 - smooth(LAKE.r * 0.55, LAKE.r * 1.15, dl)); }
  const dm = Math.hypot(x - MINI.x, z - MINI.z) / MINI.r;
  return lerp(h, -7, smooth(0.82, 1.04, Math.min(d, dm + 0.06) + (fbm2(x * 0.012 + 7, z * 0.012) - 0.47) * 0.14));
}
for (const p of POIS) p.h = Math.max(baseH(p.x, p.z), 3.5);

export function terrainH(x, z) {
  let h = baseH(x, z);
  if (WORLD_KIND === 'ciudad') return h;
  for (const p of POIS) {
    const dx = x - p.x, dz = z - p.z, R = p.r + 14, d2 = dx * dx + dz * dz;
    if (d2 < R * R) h = lerp(h, p.h, 1 - smooth(p.r, R, Math.sqrt(d2)));
  }
  return h;
}
export function terrainNormalY(x, z) {
  const e = 0.8, dx = terrainH(x + e, z) - terrainH(x - e, z), dz = terrainH(x, z + e) - terrainH(x, z - e);
  return 2 * e / Math.hypot(dx, 2 * e, dz);
}
export function segDist(x, z, s) {
  const vx = s.bx - s.ax, vz = s.bz - s.az, t = clamp(((x - s.ax) * vx + (z - s.az) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t));
}
export function pathMask(x, z) {
  let m = 0;
  const wob = (vnoise(x * 0.08, z * 0.08) - 0.5) * 2.2;
  for (const s of PATHS) {
    if (x < Math.min(s.ax, s.bx) - 6 || x > Math.max(s.ax, s.bx) + 6 || z < Math.min(s.az, s.bz) - 6 || z > Math.max(s.az, s.bz) + 6) continue;
    m = Math.max(m, 1 - smooth(1.4, 3.1, segDist(x, z, s) + wob));
  }
  return m;
}
export function poiMask(x, z) {
  let m = 0;
  for (const p of POIS) {
    if (p.mansion) continue;
    const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > (p.r + 8) ** 2) continue;
    const d = Math.sqrt(dx * dx + dz * dz) + (vnoise(x * 0.15, z * 0.15) - 0.5) * 5; m = Math.max(m, 1 - smooth(p.r * 0.72, p.r * 0.95, d));
  }
  return m;
}
/* pesos de suelo: [pasto, tierra, arena, roca] */
export function splatAt(x, z, h = terrainH(x, z), ny = terrainNormalY(x, z)) {
  const n = fbm2(x * 0.06, z * 0.06);
  if (WORLD_KIND === 'ciudad') { const sand = 1 - smooth(1.2, 3.0, h); return [1 - sand, 0, sand, 0]; }
  const pm = poiMask(x, z);
  const rock = Math.max(1 - smooth(0.66, 0.84, ny + (n - 0.5) * 0.12), smooth(25, 30, h + (n - 0.5) * 3) * 0.6) * (1 - pm * 0.85);
  const sand = 1 - smooth(0.9, 2.1, h + (n - 0.5) * 0.9);
  const dirt = Math.max(pm, pathMask(x, z) * 0.95, smooth(0.66, 0.74, fbm2(x * 0.03 + 40, z * 0.03)) * 0.55);
  const wr = rock, ws = sand * (1 - rock), wd = dirt * (1 - rock) * (1 - sand), wg = Math.max(0, 1 - wr - ws - wd);
  const s = wr + ws + wd + wg || 1;
  return [wg / s, wd / s, ws / s, wr / s];
}
