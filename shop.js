/* ECO — avatares, monedas y tienda (todo se guarda en este navegador) */

export const RARS = [
  { n: 'Común', c: '#b4bac1', price: 150 },
  { n: 'Poco común', c: '#55cc5f', price: 300 },
  { n: 'Raro', c: '#3f97f0', price: 600 },
  { n: 'Épico', c: '#bb66f5', price: 1000 },
  { n: 'Legendario', c: '#f9ab2a', price: 1800 },
  { n: 'Ultra', c: '#8fe3ff', price: 3000 },
  { n: 'SECRETO', c: '#ff2b4e', price: 0 },
  { n: '???', c: '#ff5cf0', price: 0 },
];
/* 40 estilos × 3 cuerpos = 120 avatares en la tienda, más 4 exclusivos de cofres */
const THEMES = [
  ['Arena', 0xd8c4a0, 0x6b5a44, 0xf2e6c8, 'gorra', 0], ['Pizarra', 0x5f6b78, 0x2a2f36, 0xbfc8d2, 'gorra', 0],
  ['Musgo', 0x6f8a4e, 0x3a4a2a, 0xc8d8a0, 'vincha', 0], ['Ladrillo', 0xb0583c, 0x4a2a20, 0xf0c8a8, 'gorra', 0],
  ['Cielo', 0x7fb6e0, 0x2a4a6a, 0xffffff, 'auriculares', 0], ['Menta', 0x8ee0c0, 0x2f6a5a, 0xffffff, 'vincha', 0],
  ['Durazno', 0xf2b48a, 0x8a4a2a, 0xfff0e0, 'gafas', 0], ['Lavanda', 0xb8a6e0, 0x4a3a7a, 0xf0e8ff, 'orejas', 0],
  ['Carbón', 0x3a3d42, 0x1c1d20, 0xff7a2a, 'casco', 0], ['Nieve', 0xeef2f6, 0x8a96a6, 0x46a0e0, 'gorra', 0],
  ['Mostaza', 0xd8b040, 0x5a4a1a, 0x2a2a2a, 'sombrero', 0], ['Vino', 0x7a2a3a, 0x2a1016, 0xf0c0c8, 'vincha', 0],
  ['Océano', 0x2a6a9a, 0x123048, 0x8fe3ff, 'gafas', 0], ['Cacao', 0x7a5236, 0x3a2416, 0xf2d0a0, 'gorra', 0],
  ['Limón', 0xe8f048, 0x4a5a10, 0x2a2a2a, 'auriculares', 1], ['Chicle', 0xff8ac8, 0x8a2a6a, 0xffffff, 'orejas', 1],
  ['Turquesa', 0x30c8c0, 0x0f4a48, 0xffd23f, 'antenas', 1], ['Fuego', 0xe8502a, 0x5a1a0a, 0xffd23f, 'cresta', 1],
  ['Selva', 0x2f9a4a, 0x0f3a1a, 0xf2e04a, 'sombrero', 1], ['Uva', 0x7a3ab8, 0x2a1048, 0xd8b0ff, 'cuernos', 1],
  ['Cobre', 0xc87a40, 0x5a3010, 0x46f2e2, 'casco', 1], ['Glaciar', 0xbfe8ff, 0x4a7aa0, 0xffffff, 'antenas', 1],
  ['Atardecer', 0xff9a4a, 0x8a2a5a, 0xffe08a, 'gafas', 1], ['Noche', 0x2a4a3a, 0x0a1a12, 0x6ff7a0, 'orejas', 1],
  ['Neón', 0x2aff9a, 0x0a1a2a, 0xff4fd8, 'auriculares', 2], ['Galaxia', 0x3a2a7a, 0x0a0a2a, 0x8fe3ff, 'antenas', 2],
  ['Magma', 0x3a1a10, 0xff5a10, 0xffd23f, 'cuernos', 2], ['Zafiro', 0x2050d0, 0x0a1a50, 0xbfe8ff, 'corona', 2],
  ['Esmeralda', 0x10a060, 0x04301a, 0xf2e6a0, 'corona', 2], ['Corsario', 0x2a2a2a, 0x8a1a1a, 0xf2c230, 'sombrero', 2],
  ['Astronauta', 0xf4f6f8, 0x8a96a6, 0xff7a2a, 'casco', 2],
  ['Dragón', 0x1a7a3a, 0xf2c230, 0xff3b3b, 'cuernos', 3], ['Tormenta', 0x6a3ab8, 0x1a0a3a, 0x9ad8ff, 'halo', 3],
  ['Sombra', 0x1a1c22, 0x8a1a1a, 0xe0e0e0, 'vincha', 3], ['Shogun', 0x8a1a1a, 0x1a1a1a, 0xf2c230, 'casco', 3],
  ['Hada', 0xf2a8e0, 0x6ac8a0, 0xffffff, 'halo', 3],
  ['Oro Real', 0xe0b040, 0x6a4a10, 0xffffff, 'corona', 4, true], ['Cromo', 0xc9ced4, 0x2a2d31, 0x46f2e2, 'antenas', 4, true],
  ['Ángel', 0xf8f4ea, 0xe0c070, 0xfff6c0, 'halo', 4],
  ['Eco Puro', 0x46f2e2, 0x0a3a3a, 0xffffff, 'halo', 5, true],
];
const BODIES = [['s', 'Explorador'], ['m', 'Exploradora'], ['x', 'Robot']];
export const AVATARS = [{ id: 'base', name: 'Recluta', body: 's', rar: 0, price: 0, pal: { body: 's', female: false, tint: 0xffffff, glider: 0xff7a2a } }];
for (const [name, p, s, a, acc, rar, metal] of THEMES) {
  for (const [body, bn] of BODIES) {
    const id = (name + '-' + body).toLowerCase().normalize('NFD').replace(/[^a-z0-9-]/g, '');
    AVATARS.push({ id, name: `${name} · ${bn}`, theme: name, body, rar, price: RARS[rar].price, pal: { body, primary: p, secondary: s, accent: a, acc, metal: !!metal, glider: a === 0xffffff ? p : a } });
  }
}
export const EXCLUSIVE = [
  { id: 'carmesi', name: 'Carmesí', body: 'x', rar: 6, price: 0, only: 'SECRETO', pal: { body: 'x', primary: 0xff2b4e, secondary: 0x1a0408, accent: 0xff2b4e, acc: 'cuernos', metal: true, glider: 0xff2b4e } },
  { id: 'eclipse', name: 'Eclipse', body: 'm', rar: 6, price: 0, only: 'SECRETO', pal: { body: 'm', primary: 0x2a2440, secondary: 0x1a0a14, accent: 0xff2b4e, acc: 'halo', glider: 0x1a1a2a } },
  { id: 'fenix', name: 'Fénix', body: 's', rar: 6, price: 0, only: 'SECRETO', pal: { body: 's', primary: 0xff7a20, secondary: 0xffd23f, accent: 0xffd23f, acc: 'cresta', glider: 0xff7a20 } },
  { id: 'prisma', name: 'Prisma', body: 'x', rar: 7, price: 0, only: '???', pal: { body: 'x', primary: 0xff5cf0, secondary: 0x34c6ff, accent: 0xffffff, acc: 'corona', metal: true, rainbow: true, glider: 0xff5cf0 } },
];
AVATARS.push(...EXCLUSIVE);
export const byId = (id) => AVATARS.find((a) => a.id === id) || AVATARS[0];
/* emotes: bailes y gestos que se compran con monedas (tecla B en la partida) */
export const EMOTES = [
  { id: 'saludo', name: 'Saludo', icon: '👋', rar: 0, price: 0, dur: 2.6 }, { id: 'aplauso', name: 'Aplauso', icon: '👏', rar: 0, price: 200, dur: 3 },
  { id: 'saltos', name: 'Saltitos', icon: '🦘', rar: 0, price: 300, dur: 3.2 }, { id: 'festejo', name: 'Festejo', icon: '🙌', rar: 1, price: 350, dur: 3 },
  { id: 'musculos', name: 'Músculos', icon: '💪', rar: 1, price: 450, dur: 3 }, { id: 'baile', name: 'Baile', icon: '💃', rar: 1, price: 500, dur: 5 },
  { id: 'pasito', name: 'Pasito', icon: '🕺', rar: 2, price: 650, dur: 5 }, { id: 'ola', name: 'La ola', icon: '🌊', rar: 2, price: 700, dur: 4 },
  { id: 'helicoptero', name: 'Helicóptero', icon: '🚁', rar: 2, price: 750, dur: 4 }, { id: 'robot', name: 'Robot', icon: '🤖', rar: 3, price: 1000, dur: 5 },
  { id: 'giro', name: 'Trompo', icon: '🌀', rar: 3, price: 1100, dur: 3.5 }, { id: 'meditar', name: 'Meditar', icon: '🧘', rar: 4, price: 1500, dur: 6 },
];
export const emoteById = (id) => EMOTES.find((e) => e.id === id) || EMOTES[0];
export const SHOP_COUNT = AVATARS.filter((a) => a.price > 0).length;

/* ---------- monedero ---------- */
const KEY = 'eco-wallet-v1';
let W = null;
function load() {
  if (W) return W;
  try { W = JSON.parse(localStorage.getItem(KEY)); } catch (e) { W = null; }
  if (!W || typeof W.coins !== 'number') W = { coins: 500, owned: ['base'], eq: 'base', games: 0 };
  if (!W.owned.includes('base')) W.owned.push('base');
  if (!Array.isArray(W.emotes)) W.emotes = ['saludo'];
  if (!W.emote || !W.emotes.includes(W.emote)) W.emote = 'saludo';
  return W;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(W)); } catch (e) { /* sin almacenamiento: se pierde al cerrar */ } }
export const wallet = () => load();
export const coins = () => load().coins;
export const owns = (id) => load().owned.includes(id);
export const equipped = () => byId(load().eq);
export function addCoins(n) { load().coins = Math.max(0, Math.round(W.coins + n)); save(); return W.coins; }
export function buy(id) {
  const a = byId(id); load();
  if (W.owned.includes(id) || a.price <= 0 || W.coins < a.price) return false;
  W.coins -= a.price; W.owned.push(id); W.eq = id; save(); return true;
}
export function grant(id) { load(); if (!W.owned.includes(id)) { W.owned.push(id); save(); return true; } return false; }
export function equip(id) { load(); if (!W.owned.includes(id)) return false; W.eq = id; save(); return true; }
export function buyEmote(id) { const e = emoteById(id); load(); if (W.emotes.includes(id) || W.coins < e.price) return false; W.coins -= e.price; W.emotes.push(id); W.emote = id; save(); return true; }
export function equipEmote(id) { load(); if (!W.emotes.includes(id)) return false; W.emote = id; save(); return true; }
export function countGame() { load().games = (W.games || 0) + 1; save(); }
/* un avatar al azar para los Ecos rivales (los comunes son más frecuentes) */
export function randomAvatar() {
  const w = [10, 6, 3, 1.4, 0.6, 0.25];
  const pool = AVATARS.filter((a) => a.rar <= 5 && a.id !== 'base');
  let tot = 0; for (const a of pool) tot += w[a.rar] / 3;
  let r = Math.random() * tot;
  for (const a of pool) { r -= w[a.rar] / 3; if (r <= 0) return a; }
  return pool[0];
}
