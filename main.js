import * as THREE from 'three';
import * as GX from './gfx.js';
import { AutoQuality, initialQuality } from './quality.js';
import { WORLD, ISLAND_R, MINI, POIS, PATHS, CITY, WORLD_KIND, setWorld, terrainH, splatAt, segDist } from './terrain.js';
import * as SHOP from './shop.js';
import * as CLOUD from './cloud.js';
import { ECO_COURSES, ECO_MISSIONS, ECO_OPENERS, ECO_ITEM_NAME } from './eco-missions.js';
import { VARIANTS, VARIANT_BY } from './modos.js';
import * as I18N from './i18n.js';
I18N.setLang(I18N.detect(), false);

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
  escudo: { n: 'Burbuja', s: 'Burbuja', rar: 0, uses: 1, dur: 6, d: 'Soplás una burbuja gigante: 6 s en que nada te afecta (ni la tormenta, ni la lava, ni que te atrapen)' },
  jetpack: { n: 'Jetpack', s: 'Jetpack', rar: 4, uses: 1, dur: 9, d: 'Mantené Espacio para volar durante 9 s' },
  alas: { n: 'Alas de Eco', s: 'Alas', rar: 5, uses: 1, dur: 16, d: 'Vuelo libre 16 s: Espacio sube, Shift acelera' },
  hielo: { n: 'Rayo de Hielo', s: 'Hielo', rar: 3, uses: 3, d: 'Apuntá a otro jugador y lo congelás 5 s (no lastima)' },
  trampolin: { n: 'Trampolín', s: 'Trampolín', rar: 1, uses: 2, d: 'Lo apoyás en el piso: el que salta arriba sale volando' },
  portal: { n: 'Portales', s: 'Portal', rar: 6, uses: 2, d: 'Dos tiros: el primero pone el portal naranja donde apuntás y el segundo el azul. Entrás por uno y salís por el otro, ida y vuelta, durante 30 s. Solo vos podés entrar' },
  nube: { n: 'Nube Saltarina', s: 'Nube', rar: 2, uses: 2, d: 'Una nube te levanta 9 metros y te sostiene un rato' },
  iman: { n: 'Imán de Monedas', s: 'Imán', rar: 2, uses: 1, dur: 12, d: 'Las monedas cercanas vuelan hacia vos durante 12 s' },
  globos: { n: 'Globos', s: 'Globos', rar: 1, uses: 2, dur: 6, d: 'Te elevan despacio 6 s y después planeás' },
  humo: { n: 'Nube de Colores', s: 'Humo', rar: 1, uses: 2, d: 'Una nube de colores que esconde a los que están adentro' },
  miel: { n: 'Charco de Miel', s: 'Miel', rar: 1, uses: 3, d: 'El que pisa el charco camina en cámara lenta' },
  banana: { n: 'Cáscara de Banana', s: 'Banana', rar: 0, uses: 3, d: 'La dejás atrás: el que la pisa resbala y da vueltas' },
  soplador: { n: 'Soplador', s: 'Soplador', rar: 2, uses: 4, d: 'Un ventarrón que empuja a los que tenés adelante' },
  paraguas: { n: 'Paraguas', s: 'Paraguas', rar: 0, uses: 1, dur: 20, d: 'Caés despacito durante 20 s' },
  hongo: { n: 'Hongo Achicador', s: 'Hongo', rar: 3, uses: 1, dur: 15, d: 'Te hacés chiquito 15 s: cuesta mucho verte' },
  botas: { n: 'Botas Saltarinas', s: 'Botas', rar: 1, uses: 1, dur: 15, d: 'Saltos altísimos durante 15 s' },
  teletransporte: { n: 'Teletransportador', s: 'Teletransp.', rar: 3, uses: 2, d: 'Aparecés hasta 26 m más adelante' },
  escalera: { n: 'Escalera Plegable', s: 'Escalera', rar: 1, uses: 2, d: 'Arma al instante una escalera de rampas' },
  brujula: { n: 'Brújula del Tesoro', s: 'Brújula', rar: 2, uses: 1, dur: 20, d: 'Te marca la pista o el cofre más cercano durante 20 s' },
  patineta: { n: 'Patineta Voladora', s: 'Patineta', rar: 4, uses: 1, dur: 14, d: 'Flotás sobre el piso, el agua y la lava, más rápido, 14 s' },
  bateria: { n: 'Batería de Luz', s: 'Batería', rar: 2, uses: 1, d: 'Te carga 45 de luz al instante (en otros modos, un turbo)' },
  gelatina: { n: 'Muro de Gelatina', s: 'Gelatina', rar: 2, uses: 2, d: 'Una pared que rebota a los que la chocan (18 s)' },
  reloj: { n: 'Reloj de Arena', s: 'Reloj', rar: 5, uses: 1, dur: 6, d: 'Todos los que están cerca tuyo van en cámara lenta 6 s' },
  vallas: { n: 'Lanzavallas', s: 'Vallas', rar: 2, uses: 6, d: 'Disparás un rayito y donde pega aparece una valla chiquita: el que viene tiene que saltarla' },
  jabon: { n: 'Charco de Jabón', s: 'Jabón', rar: 1, uses: 2, d: 'Dejás un charco de jabón: el que lo pisa sale patinando' },
  cohete: { n: 'Cohete de Bolsillo', s: 'Cohete', rar: 2, uses: 2, d: 'Despegás como un cohete y volás 8 s (Espacio para subir); después bajás planeando' },
  aspiradora: { n: 'Aspiradora', s: 'Aspiradora', rar: 2, uses: 1, dur: 8, d: 'Durante 8 s chupás monedas y orbes desde 22 m' },
  camaleon: { n: 'Pintura Camaleón', s: 'Camaleón', rar: 3, uses: 1, dur: 15, d: 'Durante 15 s, si te quedás quieto casi no te ven' },
  burbujas: { n: 'Máquina de Burbujas', s: 'Burbujas', rar: 1, uses: 2, d: 'Llena el lugar de burbujas: adentro casi no te ven' },
  pogo: { n: 'Saltarín Pogo', s: 'Pogo', rar: 2, uses: 1, dur: 10, d: 'Durante 10 s rebotás solo, cada vez más alto' },
  linterna: { n: 'Linterna Mágica', s: 'Linterna', rar: 2, uses: 1, dur: 10, d: 'Durante 10 s ves a los escondidos y disfrazados que tenés adelante' },
  silbato: { n: 'Silbato Mareador', s: 'Silbato', rar: 3, uses: 1, d: 'Los que están a menos de 15 m quedan mareados y lentos 2 s' },
  sorpresa: { n: 'Caja Sorpresa', s: 'Sorpresa', rar: 1, uses: 1, d: 'Sale un objeto al azar y un puñado de monedas' },
  puente: { n: 'Puente Arcoíris', s: 'Puente', rar: 3, uses: 1, d: 'Arma un puente de 16 m hacia adelante que dura 20 s' },
  rebobinar: { n: 'Rebobinador', s: 'Rebobinar', rar: 3, uses: 1, d: 'Te devuelve a donde estabas hace 5 segundos' },
  pelota: { n: 'Pelota Saltarina', s: 'Pelota', rar: 0, uses: 3, d: 'Tirás una pelota que rebota y empuja al que toca (sin lastimar)' },
  /* SECRETO: solo salen del cofre SECRETO */
  tornado: { n: 'Tornado de Bolsillo', s: 'Tornado', rar: 6, uses: 2, d: 'Soltás un tornadito que avanza y levanta por el aire a todos los que toca (caen planeando, sin lastimarse)' },
  ventisca: { n: 'Ventisca', s: 'Ventisca', rar: 6, uses: 1, d: 'Congela 3 s a todos los que estén a menos de 12 m tuyo' },
  antigravedad: { n: 'Antigravedad', s: 'Antigrav.', rar: 6, uses: 1, dur: 12, d: 'Durante 12 s saltás altísimo y caés despacito, como en la Luna' },
  remolino: { n: 'Remolino de Confeti', s: 'Remolino', rar: 6, uses: 1, d: 'Una ola de confeti que manda a volar y marea a todos los que están a 15 m' },
  /* ???: solo sale del cofre ??? */
  gigante: { n: 'Hongo Gigante', s: 'Gigante', rar: 7, uses: 1, dur: 12, d: 'Durante 12 s sos gigante: corrés y saltás más y apartás a todos al pasar' },
  estrella: { n: 'Estrella Prisma', s: 'Estrella', rar: 7, uses: 1, dur: 10, d: '10 s de estrella: corrés más, nada te congela ni te atrapa, y empujás a todos los que tocás' },
  libros: { n: 'Huevo del Gigante de Libros', s: 'Huevo', rar: 7, uses: 1, d: 'Ponés el huevo y a los 3 s sale un gigante hecho de libros que persigue a 5 personas. En el Battle Royale las deja afuera (sin luz); en los otros modos las encierra 6 s en una pila de libros' },
  lunar: { n: 'Rayo Lunar', s: 'Lunar', rar: 7, uses: 2, d: 'Levitás mientras se carga la energía de la luna y lanzás un rayo enorme hacia donde apuntás: manda lejos a todos los que toca (en el Battle Royale les saca 35 de luz)' },
  /* raro */
  balde: { n: 'Balde de Luz', s: 'Balde', rar: 2, uses: 1, d: 'Te tomás el líquido celeste y te carga 25 de luz (en otros modos, un turbo corto)' },
  /* objetos dibujados por Bruno */
  tridente: { n: 'Tridente', s: 'Tridente', rar: 3, uses: 4, d: 'Te impulsa con fuerza hacia adelante y aparta a los que estén en el camino' },
  alterarealidades: { n: 'Alterarealidades', s: 'Alterar.', rar: 7, uses: 1, d: 'Un rayo de luz violeta: el que apuntás se va 1 minuto a un universo paralelo, todo violeta y de terror. Ve lo que pasa pero no puede tocar a nadie, y vuelve con 10 de luz' },
  apagado: { n: 'Botón de Apagado', s: 'Apagado', rar: 4, uses: 3, d: 'Apuntá y apretá: el otro queda apagado y congelado 5 s' },
  oscurecedor: { n: 'Oscurecedor', s: 'Oscurec.', rar: 5, uses: 10, d: '10 rayitos de luz oscura: cada uno le saca 10 de luz al que le pega' },
  ventilador: { n: 'Ventilador', s: 'Ventilador', rar: 3, uses: 1, dur: 7.5, d: 'Volás como un helicóptero durante 7,5 s (Espacio para subir)' },
  superpuno: { n: 'Súper Puño', s: 'Súper Puño', rar: 5, uses: 10, d: '10 piñas: cada una le saca 20 de luz al que le pegás' },
  bolafuego: { n: 'Bola de Fuego Sobrecargada', s: 'Bola Fuego', rar: 6, uses: 5, d: '5 tiros de un rayo de fuego que saca 40 de luz' },
  cartas: { n: 'Cartas de Truco', s: 'Cartas', rar: 7, uses: 100, d: 'Mantené el clic: tirás 5 cartas por segundo (100 en total). Cada carta saca 5 de luz' },
  bombilla: { n: 'Bombilla de Luz', s: 'Bombilla', rar: 1, uses: 2, d: 'Un flash que deja ciegos 3 s a los que están cerca tuyo' },
  lanza: { n: 'Lanza del Tejido Cósmico', s: 'Lanza', rar: 7, uses: 2, d: 'La tirás y rasga el tejido del universo: un remolino chupa a los que están cerca (les saca 25 de luz) y a los 3 s viajás hasta la lanza' },
  red: { n: 'Red', s: 'Red', rar: 0, uses: 2, d: 'Tirás una red: el primero que agarra queda atrapado 3 s' },
  doblefilo: { n: 'Doble Filo Mágico', s: 'Doble Filo', rar: 5, uses: 6, d: 'Girás con el hacha mágica: empuja a todos los que estén a 4 m y les saca 15 de luz' },
  pincel: { n: 'Pincel', s: 'Pincel', rar: 4, uses: 1, d: 'Clic para activarlo: tenés 10 s para dibujar paredes manteniendo el clic. Las paredes se pueden romper' },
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
  doble: { n: 'Modo Eco', sub: 'Misiones con tu copia', world: 'isla', gad: ['turbo'], build: false, tag: false },
  br: { n: 'Battle Royale', sub: 'Último en brillar', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'radar', 'senuelo', 'capa', 'escudo', 'jetpack', 'alas', 'hielo', 'trampolin', 'nube', 'iman', 'globos', 'humo', 'miel', 'banana', 'soplador', 'paraguas', 'hongo', 'botas', 'teletransporte', 'escalera', 'brujula', 'patineta', 'bateria', 'balde', 'gelatina', 'reloj', 'vallas', 'jabon', 'cohete', 'aspiradora', 'camaleon', 'burbujas', 'pogo', 'silbato', 'sorpresa', 'puente', 'rebobinar', 'pelota', 'tridente', 'apagado', 'oscurecedor', 'ventilador', 'superpuno', 'bombilla', 'red', 'doblefilo', 'pincel'], build: true, tag: true },
  esc: { n: 'Escondite', sub: '100 jugadores en la ciudad', world: 'ciudad', gad: ['turbo', 'impulso', 'garfio', 'radar', 'senuelo', 'capa', 'disfraz', 'escudo', 'hielo', 'trampolin', 'globos', 'humo', 'miel', 'banana', 'soplador', 'paraguas', 'hongo', 'botas', 'teletransporte', 'patineta', 'gelatina', 'reloj', 'vallas', 'jabon', 'cohete', 'aspiradora', 'camaleon', 'burbujas', 'pogo', 'linterna', 'silbato', 'sorpresa', 'rebobinar', 'pelota', 'tridente', 'apagado', 'ventilador', 'bombilla', 'red', 'pincel'], build: false, tag: true },
  carrera: { n: 'Carrera de Ecos', sub: 'Aros por toda la isla', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'alas', 'jetpack', 'hielo', 'trampolin', 'globos', 'miel', 'banana', 'soplador', 'paraguas', 'botas', 'teletransporte', 'patineta', 'reloj', 'vallas', 'jabon', 'cohete', 'pogo', 'silbato', 'sorpresa', 'puente', 'rebobinar', 'pelota', 'tridente', 'ventilador', 'red', 'bombilla', 'apagado'], build: false, tag: false },
  tesoro: { n: 'Caza del Tesoro', sub: 'El que junta más monedas', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'radar', 'jetpack', 'alas', 'capa', 'hielo', 'trampolin', 'nube', 'iman', 'globos', 'humo', 'soplador', 'paraguas', 'hongo', 'botas', 'teletransporte', 'brujula', 'patineta', 'reloj', 'vallas', 'jabon', 'cohete', 'aspiradora', 'camaleon', 'burbujas', 'pogo', 'silbato', 'sorpresa', 'puente', 'rebobinar', 'pelota', 'tridente', 'ventilador', 'red', 'bombilla', 'apagado', 'superpuno', 'pincel', 'doblefilo', 'oscurecedor'], build: false, tag: false },
  lava: { n: 'El Piso es Lava', sub: 'Subí o te quemás los pies', world: 'isla', gad: ['impulso', 'garfio', 'jetpack', 'alas', 'escudo', 'turbo', 'hielo', 'trampolin', 'nube', 'globos', 'soplador', 'paraguas', 'botas', 'teletransporte', 'escalera', 'patineta', 'gelatina', 'reloj', 'vallas', 'cohete', 'pogo', 'silbato', 'sorpresa', 'puente', 'rebobinar', 'pelota', 'tridente', 'ventilador', 'pincel', 'red', 'bombilla', 'superpuno', 'doblefilo'], build: true, tag: false },
  corona: { n: 'La Corona', sub: 'Quedate en los círculos', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'jetpack', 'alas', 'escudo', 'hielo', 'trampolin', 'globos', 'humo', 'miel', 'banana', 'soplador', 'paraguas', 'botas', 'teletransporte', 'patineta', 'gelatina', 'reloj', 'vallas', 'jabon', 'cohete', 'burbujas', 'pogo', 'silbato', 'sorpresa', 'rebobinar', 'pelota', 'tridente', 'superpuno', 'doblefilo', 'red', 'bombilla', 'apagado', 'oscurecedor', 'ventilador', 'pincel'], build: false, tag: false },
  congelados: { n: 'Mancha Congelada', sub: 'Rojos contra azules', world: 'ciudad', gad: ['turbo', 'impulso', 'garfio', 'radar', 'capa', 'escudo', 'hielo', 'trampolin', 'globos', 'humo', 'miel', 'banana', 'soplador', 'botas', 'teletransporte', 'patineta', 'gelatina', 'reloj', 'vallas', 'jabon', 'cohete', 'camaleon', 'burbujas', 'pogo', 'silbato', 'sorpresa', 'rebobinar', 'pelota', 'tridente', 'red', 'bombilla', 'apagado', 'ventilador', 'pincel'], build: false, tag: false },
  papa: { n: 'Papa Caliente', sub: 'Pasala antes de que se queme', world: 'ciudad', gad: ['turbo', 'impulso', 'garfio', 'capa', 'escudo', 'hielo', 'trampolin', 'globos', 'humo', 'miel', 'banana', 'soplador', 'botas', 'teletransporte', 'patineta', 'gelatina', 'reloj', 'vallas', 'jabon', 'cohete', 'burbujas', 'pogo', 'silbato', 'sorpresa', 'rebobinar', 'pelota', 'tridente', 'red', 'bombilla', 'apagado', 'ventilador', 'pincel'], build: false, tag: false },
  bandera: { n: 'Atrapá la Bandera', sub: 'Rojos contra azules', world: 'ciudad', gad: ['turbo', 'impulso', 'garfio', 'radar', 'capa', 'escudo', 'hielo', 'trampolin', 'globos', 'humo', 'miel', 'banana', 'soplador', 'botas', 'teletransporte', 'patineta', 'gelatina', 'reloj', 'vallas', 'jabon', 'cohete', 'burbujas', 'pogo', 'silbato', 'sorpresa', 'rebobinar', 'pelota', 'tridente', 'red', 'bombilla', 'apagado', 'ventilador', 'pincel', 'superpuno'], build: false, tag: false },
  estrellas: { n: 'Lluvia de Estrellas', sub: 'Juntá las que caen', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'jetpack', 'alas', 'escudo', 'hielo', 'trampolin', 'nube', 'iman', 'globos', 'humo', 'miel', 'banana', 'soplador', 'paraguas', 'botas', 'teletransporte', 'patineta', 'reloj', 'vallas', 'jabon', 'cohete', 'aspiradora', 'pogo', 'silbato', 'sorpresa', 'rebobinar', 'pelota', 'tridente', 'superpuno', 'doblefilo', 'red', 'bombilla', 'oscurecedor', 'ventilador', 'pincel'], build: false, tag: false },
  luzroja: { n: 'Luz Roja, Luz Verde', sub: 'Que el Guardián no te vea moverte', world: 'isla', gad: ['turbo', 'impulso', 'botas', 'patineta', 'trampolin', 'globos', 'banana', 'miel', 'hielo', 'red', 'bombilla', 'tridente', 'ventilador'], build: false, tag: false },
  pintura: { n: 'Pintura en Equipos', sub: 'Pintá la ciudad de tu color', world: 'ciudad', gad: ['turbo', 'impulso', 'garfio', 'jetpack', 'alas', 'trampolin', 'globos', 'banana', 'miel', 'soplador', 'botas', 'patineta', 'teletransporte', 'ventilador', 'tridente', 'pincel'], build: false, tag: false },
  futbol: { n: 'Fútbol de Ecos', sub: '8 contra 8', world: 'isla', gad: ['turbo', 'impulso', 'botas', 'banana', 'miel', 'hielo', 'trampolin'], build: false, tag: false },
  gigantes: { n: 'Escapá de los Gigantes', sub: 'Gigantes de Libros', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'jetpack', 'alas', 'capa', 'escudo', 'trampolin', 'nube', 'globos', 'humo', 'soplador', 'paraguas', 'botas', 'teletransporte', 'patineta', 'senuelo', 'ventilador', 'tridente', 'apagado', 'red', 'bombilla'], build: true, tag: false },
  cazacofres: { n: 'Cazadores de Cofres', sub: 'El que abre más cofres', world: 'isla', gad: ['turbo', 'impulso', 'garfio', 'radar', 'jetpack', 'alas', 'trampolin', 'nube', 'iman', 'globos', 'banana', 'miel', 'soplador', 'paraguas', 'botas', 'teletransporte', 'patineta', 'ventilador', 'tridente', 'red', 'bombilla', 'apagado'], build: false, tag: false },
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
/* variante elegida (50 modos): `mode` es el motor y `V` sus opciones */
let variant = 'br', V = {}, G_MUL = 1, SIZE_K = 1;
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
  if (doble && fy >= ROOM_Y - 1) return ROOM_Y;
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
      if (s.k === 'ceil' && s.minY - fy > 1.0) { if (c.pos.x > s.minX && c.pos.x < s.maxX && c.pos.z > s.minZ && c.pos.z < s.maxZ) { if (c.vel.y > 0) c.vel.y = 0; c.pos.y = Math.min(c.pos.y, s.minY - 1.8); } continue; } /* techo: golpe de cabeza, no empujón */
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
    return it;
  }
  near(x, z, r, fn) {
    const i0 = Math.floor((x - r) / GRID), i1 = Math.floor((x + r) / GRID), j0 = Math.floor((z - r) / GRID), j1 = Math.floor((z + r) / GRID);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.grid.get(gkey(i, j)); if (a) for (const it of a) if (it.alive && fn(it) === false) return; }
  }
  nearest(x, z, r) { let best = null, bd = r * r; this.near(x, z, r, (it) => { const d = (it.x - x) ** 2 + (it.z - z) ** 2; if (d < bd) { bd = d; best = it; } }); return best; }
  take(it) { it.alive = false; it.t = it.gran ? 0 : this.resp; }
  update(dt, t) {
    const m = this.mesh;
    const range2 = GX.Q.pickupRange ** 2;
    let count = 0;
    for (const it of this.items) {
      if (!it.alive) {
        if (this.resp > 0 && it.t > 0) { it.t -= dt; if (it.t <= 0) it.alive = true; }
        if (!it.alive) continue;
      }
      // Compactar sólo las instancias dibujadas. La grilla, los tiempos de
      // reaparición y los objetivos especiales siguen activos a toda distancia.
      if (this.kind !== 'box' && !it.big && !it.gran &&
          (it.x - camera.position.x) ** 2 + (it.z - camera.position.z) ** 2 > range2) continue;
      const s = this.size * (it.big || 1);
      _e4.set(0, t * this.spin + it.ph, 0); _q4.setFromEuler(_e4);
      _p4.set(it.x, it.y + this.h * (it.big || 1) + Math.sin(t * 2.4 + it.ph) * this.bob, it.z); _s4.set(s, s, s);
      _m4.compose(_p4, _q4, _s4); m.setMatrixAt(count++, _m4);
    }
    m.count = count;
    if (count) {
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, count * 16);
      m.instanceMatrix.needsUpdate = true;
    }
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
    plaster: new GX.Batch(GX.M.plaster, { uv: 0.5 }), interiorPlaster: new GX.Batch(GX.M.interiorPlaster, { uv: 0.5 }), metalSkin: new GX.Batch(GX.M.metalSkin, { far: 410 }), concrete: new GX.Batch(GX.M.concrete, { uv: 0.5 }), glass: new GX.Batch(GX.M.glass, { cast: false, far: 650 }),
    paintFlat: new GX.Batch(GX.M.paintFlat, { far: 270 }), wood: new GX.Batch(GX.M.wood, { uv: 0.6, far: 420 }), parquet: new GX.Batch(GX.M.parquet, { uv: 0.5, far: 330 }), plastic: new GX.Batch(GX.M.plastic, { far: 210 }),
    carPaint: new GX.Batch(GX.M.carPaint, { far: 520 }), rubber: new GX.Batch(GX.M.rubber, { far: 260 }), chrome: new GX.Batch(GX.M.chrome, { far: 260 }),
    bark: new GX.Batch(GX.M.bark, { uv: 0.8 }), leaves: new GX.Batch(GX.M.leaves),
    tbark: new GX.Batch(GX.M.bark, { uv: 0.8, chunk: GX.TREE_CELL, lod: 'near' }), tleaves: new GX.Batch(GX.M.leaves, { chunk: GX.TREE_CELL, lod: 'near' }), timp: new GX.Batch(GX.M.timp, { cast: false, fc: false }), rock: new GX.Batch(GX.M.rock, { uv: 0.55 }),
    tiles: new GX.Batch(GX.M.tiles), roof: new GX.Batch(GX.M.roof, { far: 480 }), straw: new GX.Batch(GX.M.straw, { far: 190 }), art: new GX.Batch(GX.M.art, { far: 220 }), asphalt: new GX.Batch(GX.M.asphalt), vereda: new GX.Batch(GX.M.vereda, { uv: 0.625 }), glow: new GX.Batch(GX.M.glowV, { cast: false, far: 460 }), winGlow: new GX.Batch(GX.M.winGlow, { cast: false, recv: false, far: 900 }), lpool: new GX.Batch(GX.M.lpool, { cast: false, recv: false, far: 260 }), glassT: new GX.Batch(GX.M.glassT, { cast: false, recv: false, far: 240 }), hbrick: new GX.Batch(GX.M.hbrick, { uv: 0.83 }), wire: new GX.Batch(GX.M.wire, { recv: false, far: 320 }),
  };
}
let bushGrid = new Map(), noGrass = [], yards = [];
function addBushSpot(x, y, z, s) { GX.addBush(B, x, y, z, s); const q = { x, y, z, kind: 'arbusto' }; bushSpots.push(q); const k = gkey(Math.floor(x / GRID), Math.floor(z / GRID)); let a = bushGrid.get(k); if (!a) bushGrid.set(k, (a = [])); a.push(q); }
function inBush(c) { const a = bushGrid.get(gkey(Math.floor(c.pos.x / GRID), Math.floor(c.pos.z / GRID))); if (!a) return false; for (const q of a) if (Math.abs(q.x - c.pos.x) < 1.1 && Math.abs(q.z - c.pos.z) < 1.1 && Math.abs(q.y - c.pos.y) < 1.5) return true; return false; }
let chestReq = null;
/* cofres: cada partida se reparten en lugares distintos (spots de casas, escondites y campo abierto) */
function scatterChests(reqs) {
  if (!reqs.length) return;
  const pool = reqs.map((r) => ({ x: r.x, z: r.z, y: r.y }));
  const inside = hideSpots.filter((q) => q.kind === 'casa' || q.kind === 'local' || q.kind === 'depósito' || q.kind === 'mansión' || q.kind === 'edificio');
  for (const q of inside) pool.push({ x: q.x, z: q.z, y: q.y, hs: q });
  const extra = Math.round(reqs.length * 0.5);
  for (let i = 0; i < extra; i++) { const q = landPoint(); if (q && terrainH(q.x, q.z) > 1.2) pool.push({ x: q.x, z: q.z }); }
  pool.sort(() => Math.random() - 0.5);
  const tiers = reqs.map((r) => r.tier).sort(() => Math.random() - 0.5), used = [];
  for (const q of pool) {
    if (!tiers.length) break;
    if (used.some((u) => Math.abs(u.x - q.x) < 3 && Math.abs(u.z - q.z) < 3)) continue;
    used.push(q); addChest(q.x, q.z, 'chest', rand(0, 6.28), tiers.pop(), q.y);
    if (q.hs) { const i = hideSpots.indexOf(q.hs); if (i >= 0) hideSpots.splice(i, 1); }
  }
}
function buildWorld(kind = 'isla') {
  if (world) { GX.scene.remove(world); if (B) for (const b of Object.values(B)) b.dispose(); for (const f of fields()) if (f) f.mesh.dispose(); }
  // GX.init ya generó las baldosas y las alturas del mundo inicial.
  if (kind !== WORLD_KIND) { setWorld(kind); GX.setWorldTerrain(); }
  builtKind = kind;
  world = new THREE.Group(); GX.scene.add(world);
  solids = []; rayMeshes = []; camMeshes = []; pieces = new Map(); chests = []; loot = []; foots = []; REG = []; regGrid = new Map(); secretSpots = [];
  hideSpots = []; bushSpots = []; bushGrid = new Map(); noGrass = []; yards = []; lobby = null; terrainHoles = []; underRects = [];
  B = newBatches();
  grid = new Map();
  makeFields();
  chestReq = [];
  GX.touchRecord(true);
  if (kind === 'ciudad') buildCity(); else buildIslandWorld();
  buildYards();
  if (kind !== 'ciudad') addPathTracks();
  { const reqs = chestReq; chestReq = null; scatterChests(reqs); }
  GX.touchRecord(false); buildTouchGrid();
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
  GX.touchPush('caja', x, y + lv * s, z, 0, null);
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
    for (let k = 0; k < 4; k++) { const x = cx + rand(-h + 2, h - 2), z = cz + rand(-1.6, 1.6); const vis = GX.addDumpster(B, x, top, z, rand(-0.2, 0.2)); addSolid({ kind: 'box', minX: x - 0.95, maxX: x + 0.95, minZ: z - 0.55, maxZ: z + 0.55, minY: top, maxY: top + 1.35, res: 'metal', hp: 400, vis }, [proxy(PBOX, x, top + 0.65, z, 1.9, 1.3, 1.1)]); hideSpots.push({ x: x + 1.6, y: top, z, kind: 'contenedor' }); }
    for (let k = 0; k < 5; k++) addCrate(cx + rand(-h + 2, h - 2), cz + rand(-1.5, 1.5), top, 1.1);
    return;
  }
  if (type === 'edificio') {
    slab(cx - h, cx + h, cz - h, cz + h, top, 0xcfc9bd);
    const tower = (x, z, w, d, hh) => { const R = GX.addTower(B, x, top, z, w, d, hh, pick(TOWER_TONES)); addKitSolids(R.solids); for (const r of R.regions) regAdd(r); foots.push(R.foot); const sp = R.spots.slice(); if (Math.random() < 0.6) { const q = takeSpot(sp); if (q) addChest(q.x, q.z, 'chest', rand(0, 6.28), randTier(0.6), q.y); } for (const q of sp) hideSpots.push({ ...q, kind: 'edificio' }); };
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
    if (a.k === 'wall' || a.k === 'ceil' || a.k === 'floor' || (a.k === 'furn' && a.maxY - a.minY > 1.4)) meshes.forEach(camAdd); /* muebles altos también frenan la cámara */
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
  B.concrete.add(new THREE.CylinderGeometry(0.35, 0.5, 1.6, 16), GX.mtx(p.x, yF + 1.1, fz), 0xece6da, 0.5);
  B.concrete.add(new THREE.CylinderGeometry(1.3, 0.4, 0.4, 24), GX.mtx(p.x, yF + 2.0, fz), 0xece6da, 0.5);
  B.concrete.add(new THREE.CylinderGeometry(0.12, 0.2, 0.9, 12), GX.mtx(p.x, yF + 2.6, fz), 0xece6da, 0.5);
  GX.addFountainWater(B, p.x, yF, fz);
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
  if (chestReq && kind === 'chest' && tier < 5) { chestReq.push({ x, z, y: yIn, tier }); return null; } /* se reparten al final, distinto en cada partida */
  const y = yIn ?? terrainH(x, z), modelTier = kind === 'supply' ? 0 : tier;
  const cg = GX.chestGeos(modelTier, false), M = kind === 'supply' ? GX.M.supply : GX.M.chests[tier];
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
  const ch = { g, pivot, glow, x, z, y, rot, kind, tier, modelTier, base, lid, detailed: false, open: false, openT: 0, falling: kind === 'supply', balloon, indoor: yIn !== undefined, region: yIn !== undefined ? regionAt(x, y + 0.1, z) : null };
  chests.push(ch); return ch;
}
function spawnLoot(item, x, z, y) {
  if (y === undefined) y = groundHeight(x, z, 999);
  else y = groundHeight(x, z, y + 0.5);
  const g = new THREE.Group(); g.position.set(x, y, z);
  const ring = new THREE.Mesh(RING, ringMats[item.rar]); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  const model = new THREE.Group(); model.position.y = 0.7; g.add(model);
  const mm = GX.itemMesh(item), bs = mm.geometry.boundingSphere; mm.scale.setScalar(Math.min(2.3, 0.62 / Math.max(0.05, bs ? bs.radius : 0.2))); model.add(mm);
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
  H.model.traverse((o) => {
    if (!o.isMesh || !o.material?.color) return;
    const source = o.material;
    o.material = source.clone();
    o.material.onBeforeCompile = source.onBeforeCompile;
    o.material.customProgramCacheKey = source.customProgramCacheKey;
    o.material.userData.ph = (k++ % 3) * 0.33;
    RAINBOW_MATS.push(o.material);
  });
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
  const av = o.avatar || (o.pal ? null : SHOP.randomAvatar());
  const pal = o.pal || av.pal;
  c.pal = pal; c.avatar = av;
  c.abil = av ? SHOP.abilityOf(av) : o.owner ? o.owner.abil : null;
  if (c.abil && c.abil.k === 'luz') c.luz = MAX_LUZ + Math.round(c.abil.v);
  c.h = GX.makeHumanoid(pal, c.isClone && !c.decoy);
  c.h.pick = c.isPlayer || (c.isClone && o.owner && o.owner.isPlayer) ? SHOP.equippedPick() : SHOP.randomPick();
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
const abilK = (c, k) => (c && c.abil && c.abil.k === k ? 1 + c.abil.v : 1);
const abilV = (c, k) => (c && c.abil && c.abil.k === k ? c.abil.v : 0);
const held = (c) => (c.sel >= 0 ? c.inv[c.sel] : null);
const friendly = (a, b) => a === b || (a.isClone && a.owner === b) || (b.isClone && b.owner === a) || (a.isClone && b.isClone && a.owner === b.owner) || !!a.alt !== !!b.alt;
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
/* aviso grande cuando un cofre te da una skin o un pico */
function rewardToast(kind, name, rar) {
  const box = $('rewards'); if (!box) return;
  const el = document.createElement('div'), r = RAR[rar] || RAR[0];
  el.className = 'reward' + (rar === 7 ? ' rw7' : rar === 6 ? ' rw6' : '');
  el.style.setProperty('--rc', r.c);
  el.innerHTML = `<b class="rk">${kind === 'skin' ? '¡SKIN NUEVA!' : '¡PICO NUEVO!'}</b><span class="rn">${rarSpan(rar, esc(name))}</span><span class="rr">${esc(r.n)} · ${kind === 'skin' ? 'ya está en tu Vestuario' : 'ya está en Picos, en la tienda'}</span>`;
  el.addEventListener('pointerdown', () => el.remove());
  box.appendChild(el);
  feed(`${kind === 'skin' ? 'Conseguiste la skin' : 'Conseguiste el pico'} ${rarSpan(rar, esc(name))}`, true, true);
  [784, 988, 1175, 1568].forEach((f, i) => sTone(f, 0.5, 0.07, 'triangle', f * 1.01, 0.5 + i * 0.12));
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 7000);
}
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
/* aparatos: un clic del gatillo y un sonido propio */
function sfxDevice(type, p) {
  const v = volAt(p); if (v < 0.03) return;
  sTone(2400, 0.02, 0.04 * v, 'square');
  if (type === 'hielo') { sNoise(0.16 * v, 0.35, 5200); sTone(1800, 0.25, 0.05 * v, 'sine', 2700, 0.02); sTone(2700, 0.2, 0.03 * v, 'sine', 3600, 0.06); }
  else if (type === 'vallas') { sTone(140, 0.09, 0.12 * v, 'square', 80); sNoise(0.14 * v, 0.06, 1800); sTone(900, 0.12, 0.04 * v, 'triangle', 1500, 0.05); }
  else if (type === 'portal') { sTone(300, 0.3, 0.07 * v, 'sawtooth', 900); sTone(600, 0.3, 0.05 * v, 'sine', 1800, 0.05); }
  else if (type === 'soplador') { sNoise(0.3 * v, 0.7, 700); sTone(90, 0.6, 0.06 * v, 'sawtooth', 120); }
  else if (type === 'burbujas') { for (let i = 0; i < 5; i++) sTone(700 + Math.random() * 700, 0.05, 0.04 * v, 'sine', 1600, i * 0.06); }
  else if (type === 'aspiradora') { sNoise(0.22 * v, 0.8, 1500); sTone(160, 0.8, 0.05 * v, 'sawtooth', 230); }
  else if (type === 'linterna') sNoise(0.06 * v, 0.03, 4000);
  else if (type === 'teletransporte') { sTone(1200, 0.25, 0.06 * v, 'sine', 200); sNoise(0.1 * v, 0.25, 2500); }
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
  if (!s.paint) for (const m of s.meshes) m.material = GX.buildMat(s.mi, k);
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
function ecoGain(n) { n *= abilK(player, 'eco'); const before = ecoE; ecoE = Math.min(100, ecoE + n); if (before < 100 && ecoE >= 100 && player && player.alive) banner('Ranura Eco lista · pulsá G', 2.2, 'eco'); }

/* ---------- objetos (gadgets) ---------- */
function useGadget(c, slot) {
  const it = c.inv[slot];
  if (!it || it.kind !== 'g' || c.useCd > 0 || c.state === 'blimp' || c.offT > 0 || c.netT > 0) return false;
  const G0 = c.abil && c.abil.k === 'objetos' && GADGETS[it.type].dur ? { ...GADGETS[it.type], dur: GADGETS[it.type].dur * (1 + c.abil.v) } : GADGETS[it.type];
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
      { const T = touchNear(c, 4.5); if (T) { c.disg = T.kind; c.propRy = T.ry || 0; GX.setProp(c.h, T.kind, T.spec); } else { c.disg = pick(GX.PROP_KINDS.slice(0, 7)); GX.setProp(c.h, c.disg); } } it.active = true;
      GX.fx.puff(V3(c.pos.x, c.pos.y + 0.8, c.pos.z), 0xe8e0d0, 2, 1, 0.3, 0.5);
      if (c.isPlayer) { banner('Sos un objeto · quedate quieto', 2, '', 'Clic de nuevo para volver a ser vos'); renderSlots(); }
      c.useCd = 0.4; sfxGadget('disfraz', c.pos);
      return true;
    case 'escudo': c.escT = G0.dur; break;
    case 'jetpack': case 'alas':
      c.fly = { kind: it.type, t: G0.dur, dur: G0.dur }; c.grap = null; c.state = 'ground'; c.h.glider.visible = false;
      if (c.onGround) { c.vel.y = 6; c.onGround = false; }
      break;
    default: if (!useNewGadget(c, it.type, G0)) return false;
  }
  it.uses--;
  if (it.uses <= 0) { c.inv[slot] = null; if (c.sel === slot) c.sel = -1; }
  c.useCd = it.type === 'cartas' ? 0.19 : it.type === 'oscurecedor' ? 0.24 : it.type === 'bolafuego' ? 0.6 : it.type === 'superpuno' ? 0.45 : 0.35;
  sfxGadget(it.type, c.pos);
  if (GX.DEVICES.has(it.type)) deviceUsed(c, it.type);
  if (c.isPlayer) { renderSlots(); stats.gadgets++; ecoGain(4); }
  return true;
}
/* escondite: con las manos (F) te convertís en un objeto; cada clic cambia de objeto y R te devuelve a vos */
/* lo que se puede tocar (muebles, árboles, autos, bancos…) queda en una grilla para encontrarlo rápido */
let touchGrid = new Map();
function buildTouchGrid() {
  touchGrid = new Map();
  for (const T of GX.TOUCH) { const k = gkey(Math.floor(T.x / GRID), Math.floor(T.z / GRID)); let a = touchGrid.get(k); if (!a) touchGrid.set(k, (a = [])); a.push(T); }
}
function touchNear(c, maxD = 3.4) {
  const f = c.isPlayer ? { x: Math.sin(yaw), z: Math.cos(yaw) } : fwd(c);
  const i0 = Math.floor(c.pos.x / GRID), j0 = Math.floor(c.pos.z / GRID), rc = regionAt(c.pos.x, c.pos.y + 0.1, c.pos.z);
  let best = null, bs = 1e9;
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
    const a = touchGrid.get(gkey(i, j)); if (!a) continue;
    for (const T of a) {
      const dx = T.x - c.pos.x, dz = T.z - c.pos.z, d = Math.hypot(dx, dz), big = T.kind === 'arbol' || T.kind === 'auto' || T.kind === 'contenedor' || T.kind === 'cama' || T.kind === 'pool' ? 1.6 : 0;
      if (d > maxD + big || Math.abs(T.y - c.pos.y) > 2.6) continue;
      const ali = d > 0.7 ? (dx * f.x + dz * f.z) / d : 1;
      if (c.isPlayer && ali < 0.15) continue;
      if (d > 1.5 && regionAt(T.x, T.y + 0.1, T.z) !== rc) continue;
      const sc = d * (1.7 - ali); if (sc < bs) { bs = sc; best = T; }
    }
  }
  return best;
}
/* escondite: con la mano (F) tocás un objeto y te convertís en ese mismo objeto; R te devuelve a vos */
function handDisguise(c) {
  if (mode !== 'esc' || c.role !== 'hider' || c.state !== 'ground' || c.swimming || c.frozenT > 0 || c.useCd > 0) return false;
  const T = touchNear(c, c.isPlayer ? 3.4 : 4.5);
  c.useCd = 0.3;
  if (!T) { if (c.isPlayer) banner('Tocá un objeto para convertirte en él', 1.8, '', 'Acercate a un mueble, una planta, un árbol, un auto, un banco… y hacé clic'); return false; }
  c.disg = T.kind; c.handDisg = true; c.propRy = T.ry || 0; GX.setProp(c.h, T.kind, T.spec); c.stillT = 0;
  GX.fx.puff(V3(c.pos.x, c.pos.y + 0.8, c.pos.z), 0xe8e0d0, 2, 1, 0.3, 0.5); sfxGadget('disfraz', c.pos);
  if (c.isPlayer) banner(`Sos ${GX.PROP_NAMES[T.kind] || 'un objeto'}`, 1.6, '', 'Tocá otra cosa para cambiar · R: volver a ser vos · quedate quieto');
  return true;
}
function endDisguise(c) {
  if (!c.disg) return;
  c.disg = null; c.handDisg = false; c.propRy = undefined; GX.setProp(c.h, null);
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
  if (!t.alive || t === a || t.state === 'blimp' || t.escT > 0 || t.protT > 0 || !!a.alt !== !!t.alt || a.offT > 0 || a.netT > 0) return false;
  if (t.isClone && !t.decoy) return false;
  if (mode === 'br') return !friendly(a, t) && !(a.isClone && !a.decoy) && a.luz > 0;
  if (mode === 'esc') return a.role === 'seeker' && t.role === 'hider' && (!hs || hs.phase === 'seek');
  return false;
}
function tagTarget(c) {
  if (!MODES[mode].tag) return null;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let best = null, bd = TAG_R + abilV(c, 'atrapar');
  for (const t of everyone) {
    if (!canTag(c, t)) continue;
    if (!c.isPlayer && t.capaT > 0) continue;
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
  /* cuando alguien se apaga, se le caen todos los objetos del inventario (en todos los modos) */
  let dropped = 0;
  c.inv.forEach((it, i) => { if (it && !it.active && it.uses > 0) { spawnLoot({ ...it }, c.pos.x + Math.cos(i * 1.26) * 1.3, c.pos.z + Math.sin(i * 1.26) * 1.3, Math.max(c.pos.y, mode === 'lava' ? lavaY + 0.4 : c.pos.y)); dropped++; } });
  if (dropped && player && Math.hypot(player.pos.x - c.pos.x, player.pos.z - c.pos.z) < 40 && !c.isPlayer) GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 16, 0xffe28a, 3, 0.1, 2, 0.6);
  if (c.offT > 0) { c.offT = 0; GX.setOff(c.h, false); }
  c.inv = [null, null, null, null, null];
  const n = aliveCount();
  c.place = n + 1;
  let line;
  if (why === 'lava') line = c.isPlayer ? 'Tocaste la lava' : `${esc(dispName(c))} tocó la lava`;
  else if (why === 'storm') line = c.isPlayer ? 'La tormenta te apagó' : `${esc(dispName(c))} se apagó en la tormenta`;
  else if (why === 'papa') line = c.isPlayer ? 'Se te quemó la papa' : `${esc(dispName(c))} se quemó con la papa`;
  else if (why === 'dark') line = c.isPlayer ? 'Se te terminó la luz' : `${esc(dispName(c))} se quedó sin luz`;
  else if (why === 'libros') line = c.isPlayer ? 'Te atrapó el Gigante de Libros' : `El Gigante de Libros${by ? ' de ' + esc(dispName(by)) : ''} atrapó a ${esc(dispName(c))}`;
  else line = by && by.isPlayer ? `Le sacaste la última luz a ${esc(dispName(c))}` : c.isPlayer ? `${esc(dispName(by))} te sacó la última luz` : `${esc(dispName(by))} apagó a ${esc(dispName(c))}`;
  feed(line, c.isPlayer || (by && by.isPlayer), true);
  if (by && by.isPlayer) { stats.outs++; ecoGain(30); }
  if (c.isPlayer) {
    matchOver = true; endTimer = 3;
    result = { win: false, place: n + 1, why, by: by ? dispName(by) : null };
    banner(why === 'lava' ? '¡Tocaste la lava!' : why === 'papa' ? '¡Se te quemó la papa!' : why === 'libros' ? '¡Te atrapó el Gigante de Libros!' : '¡Te quedaste sin luz!', 3, 'rsb', `Puesto #${n + 1}`);
  }
  if (player && player.alive && [25, 10, 5, 3, 2].includes(n) && !aliveAnnounced[n]) { aliveAnnounced[n] = true; banner(n === 2 ? '¡Quedan 2!' : `Quedan ${n}`, 2); }
}

/* ---------- recoger monedas, orbes y cajas ---------- */
function pickups(c) {
  if (!c.alive || c.state === 'blimp' || c.decoy || c.alt) return;
  const owner = c.isClone ? c.owner : c;
  const x = c.pos.x, z = c.pos.z, y = c.pos.y;
  const mag = owner.magT > 0 || owner.vacT > 0, pr = owner.vacT > 0 ? 22 : mag ? 13 : 2.2 + (owner.abil && owner.abil.k === 'iman' ? owner.abil.v : 0);
  if (coinF) coinF.near(x, z, pr + 1, (it) => {
    if ((it.x - x) ** 2 + (it.z - z) ** 2 > (mag ? 169 : (coinF.r + pr - 2.2) ** 2 * (it.big || 1)) || Math.abs(it.y - y) > (mag ? 7 : 2.6)) return;
    if (mag && owner === c && Math.random() < 0.5) GX.fx.beam(V3(it.x, it.y + 0.4, it.z), V3(x, y + 1, z), 0xffd23f, 0.03, 0.15);
    coinF.take(it); owner.coins += it.val; owner.score += mode === 'tesoro' ? it.val * (V.coinX || 1) : 0;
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
/* al usar un aparato: un pequeño retroceso, el sonido y un efecto suave en la punta (nada que lastime) */
function deviceUsed(c, type) {
  c.recoilT = 1;
  if (type !== 'garfio') sfxDevice(type, c.pos);
  const tip = GX.deviceTip(c.h, type); if (!tip) return;
  const F = GX.fx;
  if (type === 'hielo') { F.sparks(tip, 10, 0xbff4ff, 3, 0.08, 1, 0.5); F.puff(tip, 0xe0f8ff, 0.5, 0.6, 0.2, 0.5); }
  else if (type === 'vallas') F.sparks(tip, 6, 0xffd23f, 2.5, 0.07, 4, 0.25);
  else if (type === 'portal') { F.sparks(tip, 5, 0xff8a2a, 2.5, 0.07, 0, 0.35); F.sparks(tip, 5, 0x3aa8ff, 2.5, 0.07, 0, 0.35); }
  else if (type === 'garfio') F.puff(tip, 0xcfd4d8, 0.4, 0.4, 0.1, 0.4);
  else if (type === 'soplador') { F.puff(tip, 0xf0f0f0, 0.9, 0.8, 0.1, 0.35); F.puff(tip, 0xe8e8e8, 0.6, 0.6, 0.2, 0.3); }
  else if (type === 'burbujas') F.sparks(tip, 10, 0xd8f4ff, 2, 0.12, -0.5, 0.9);
  else if (type === 'aspiradora') F.puff(tip, 0xd8d0ff, 0.3, 0.4, 0, 0.3);
  else if (type === 'linterna') F.sparks(tip, 4, 0xfff2c0, 1, 0.1, 0, 0.3);
  else if (type === 'teletransporte') F.sparks(tip, 12, 0xc08aff, 3, 0.08, 0, 0.5);
}

/* ---------- 20 objetos nuevos: congelan, rebotan, esconden, empujan suave o ayudan. Ninguno lastima ---------- */
// El borde esmerilado mantiene visible al jugador a través de las caras.
const ICE_G = (() => {
  const shape = new THREE.Shape();
  for (const [i, [x,z]] of [[-.44,-.61],[.38,-.61],[.61,-.39],[.61,.46],[.42,.61],[-.4,.61],[-.61,.38],[-.61,-.46]].entries())
    i ? shape.lineTo(x,z) : shape.moveTo(x,z);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1.85, bevelSize: 0.055, bevelThickness: 0.15, bevelSegments: 1, steps: 3 });
  g.center().rotateX(-Math.PI / 2);
  const p = g.attributes.position, colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const facet = Math.sin(x * 9 + z * 6 + y * 4);
    p.setXYZ(i, x * (1 + 0.045 * facet), y + 0.035 * facet, z * (1 - 0.04 * facet));
    const edge = Math.max(Math.abs(y), Math.min(Math.abs(x), Math.abs(z)) * 1.9);
    const frost = clamp((edge - 0.6) * 2 + facet * 0.08, 0, 1);
    colors.push(0.09 + frost * 0.74, 0.48 + frost * 0.5, 1);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
})();
const ICE_M = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.54, roughness: 0.17, envMapIntensity: 1.25, depthWrite: false, emissive: 0x2a6a8a, emissiveIntensity: 0.25 });
function showIce(t) {
  if (!t.ice) {
    t.ice = new THREE.Mesh(ICE_G, ICE_M);
    t.ice.position.y = 1.0; t.ice.renderOrder = 2; t.h.root.add(t.ice);
  }
  t.ice.visible = true; t.ice.scale.setScalar(0.2);
}
const GEL_M = new THREE.MeshStandardMaterial({ color: 0x5ce08a, transparent: true, opacity: 0.72, roughness: 0.12, metalness: 0, envMapIntensity: 1.2, emissive: 0x1a5a2a, emissiveIntensity: 0.3 });
const HONEY_M = new THREE.MeshStandardMaterial({ color: 0xe8a020, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.88, envMapIntensity: 1.2 });
const SMOKE_CL = [0xff6ab0, 0x6ac8ff, 0xffe06a, 0x8aff9a, 0xc08aff, 0xff9a5a];
const TIME_M = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const PORTAL_C = [0xff8a2a, 0x3aa8ff];
let gprops = [], compassPillar = null;
function detachProp(P) {
  P.mesh?.removeFromParent();
  if (P.type === 'smoke') P.mesh.dispose();
}
function clearGadgetProps() { for (const P of gprops) { detachProp(P); if (P.solid) removeSolid(P.solid); } gprops = []; if (compassPillar && compassPillar.parent) compassPillar.parent.remove(compassPillar); compassPillar = null; }
const fwd = (c, d = 1) => ({ x: Math.sin(c.yaw) * d, z: Math.cos(c.yaw) * d });
function groundAt(x, z, y) { return groundHeight(x, z, y + 1.5); }
function addProp(P) { gprops.push(P); if (P.mesh) world.add(P.mesh); return P; }
const immune = (c) => c.escT > 0 || !c.alive || c.state === 'blimp';
function sayUse(c, text) { if (c.isPlayer) banner(text, 1.4); }

/* --- Rayo de Hielo --- */
function freeze(t, by, dur) {
  if (t.decoy) { popDecoy(t, by); return; }
  if (mode === 'congelados') { if (t.team !== undefined && by && t.team !== by.team) iceUp(t, by); return; }
  if (t.escT > 0) { GX.fx.ring(V3(t.pos.x, t.pos.y + 1, t.pos.z), 1.6, 0x9fe8ff, 0.4); if (by.isPlayer) banner('Tenía burbuja: el hielo rebotó', 1.4); return; }
  const k = 1 - (t.abil && t.abil.k === 'hielo' ? t.abil.v : 0);
  dur *= k;
  t.frozenT = Math.max(t.frozenT, dur); t.iceT = dur; t.fly = null; t.grap = null; t.vel.x = t.vel.z = 0; t.emote = null;
  if (t.state === 'glide') { t.state = 'ground'; t.h.glider.visible = false; }
  showIce(t);
  GX.fx.sparks(V3(t.pos.x, t.pos.y + 1, t.pos.z), 30, 0xcff6ff, 4, 0.09, -2, 0.7);
  if (volAt(t.pos) > 0.05) [1800, 1400, 2200].forEach((f, i) => sTone(f, 0.25, 0.05 * volAt(t.pos), 'sine', f * 0.7, i * 0.04));
  if (t.isPlayer) banner('¡Te congelaron!', 1.6, 'rsb', `${dispName(by)} te tiró el Rayo de Hielo`);
  else if (by.isPlayer) banner(`¡Congelaste a ${dispName(t)}!`, 1.3);
  if (by.isPlayer || t.isPlayer) feed(`${esc(dispName(by))} congeló a ${esc(dispName(t))}`, true);
}
function iceRay(c) {
  const { o, d } = c.isPlayer ? aimRay() : botAim(c);
  let tgt = c._gT && c._gT.alive ? c._gT : null;
  if (!tgt) {
    let best = 1e9;
    for (const t of everyone) {
      if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy)) continue;
      const vx = t.pos.x - o.x, vy = t.pos.y + 1.1 - o.y, vz = t.pos.z - o.z, L = Math.hypot(vx, vy, vz); if (L > 32 || L < 0.5) continue;
      const ang = Math.acos(clamp((vx * d.x + vy * d.y + vz * d.z) / L, -1, 1)); if (ang > 0.17) continue;
      const s = ang * L + L * 0.02; if (s < best && los(c, t)) { best = s; tgt = t; }
    }
  }
  const from = V3(c.pos.x + Math.sin(c.yaw) * 0.45, c.pos.y + 1.35, c.pos.z + Math.cos(c.yaw) * 0.45);
  if (!tgt) { const end = o.clone().addScaledVector(d, 30); GX.fx.beam(from, end, 0x9fe8ff, 0.035, 0.25); GX.fx.sparks(end, 12, 0xcff6ff, 3, 0.08, -3, 0.5); return; }
  GX.fx.beam(from, V3(tgt.pos.x, tgt.pos.y + 1.1, tgt.pos.z), 0x9fe8ff, 0.06, 0.4); GX.fx.beam(from, V3(tgt.pos.x, tgt.pos.y + 1.1, tgt.pos.z), 0xffffff, 0.02, 0.4);
  freeze(tgt, c, 5);
}

/* --- Trampolín --- */
function placeTramp(c) {
  const f = fwd(c, 2.6), x = c.pos.x + f.x, z = c.pos.z + f.z, y = groundAt(x, z, c.pos.y);
  if (Math.abs(y - c.pos.y) > 2.5) return false;
  const g = new THREE.Group(); g.position.set(x, y, z);
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.05, 28), new THREE.MeshStandardMaterial({ color: 0x1a2a4a, roughness: 0.7 })); mat.position.y = 0.55; g.add(mat);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.1, 8, 30), new THREE.MeshStandardMaterial({ color: pick([0x3a8ae8, 0xe8463c, 0x4ac86a]), roughness: 0.5 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.56; g.add(rim);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, l = new THREE.Mesh(PCYL, GX.M.chrome || mat.material); l.scale.set(0.04, 0.56, 0.04); l.position.set(Math.cos(a) * 1.25, 0.28, Math.sin(a) * 1.25); g.add(l); }
  g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  addProp({ type: 'tramp', x, y: y + 0.56, z, r: 1.3, life: 45, mesh: g, mat, k: 0 });
  GX.fx.puff(V3(x, y + 0.4, z), 0xd8e8f0, 2, 0.8, 0.3, 0.4);
  return true;
}
/* --- Portales --- */
function placePortals(c) {
  const { o, d } = c.isPlayer ? aimRay() : botAim(c);
  const dh = V3(d.x, 0, d.z); if (dh.lengthSq() < 0.01) dh.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)); dh.normalize();
  const hit = castRay(o, d, 45, c, false);
  let tx = o.x + d.x * 40, tz = o.z + d.z * 40;
  if (hit && hit.point) { tx = hit.point.x - dh.x * 1.2; tz = hit.point.z - dh.z * 1.2; }
  const ty = groundAt(tx, tz, hit && hit.point ? hit.point.y : c.pos.y + 10);
  if (mode === 'lava' && lava && lava.on && ty < lavaY + 0.2) return false;
  const ax = c.pos.x - dh.x * 0.2, az = c.pos.z - dh.z * 0.2, ay = c.pos.y;
  const mk = (x, y, z, col) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.atan2(dh.x, dh.z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.11, 10, 36), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); ring.position.y = 1.2; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); disc.position.y = 1.2; g.add(disc);
    return g;
  };
  const A = { x: ax, y: ay, z: az }, B = { x: tx, y: ty, z: tz };
  addProp({ type: 'portal', x: ax, y: ay, z: az, to: B, r: 1.0, life: 25, mesh: mk(ax, ay, az, PORTAL_C[0]), owner: c });
  addProp({ type: 'portal', x: tx, y: ty, z: tz, to: A, r: 1.0, life: 25, mesh: mk(tx, ty, tz, PORTAL_C[1]), owner: c });
  c.portCd = 1.2;
  return true;
}
/* --- Portales del jugador: dos tiros, uno por cada portal --- */
function portalMesh(x, y, z, ry, col) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.11, 10, 36), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })); ring.position.y = 1.2; g.add(ring);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); disc.position.y = 1.2; g.add(disc);
  return g;
}
function shootPortal(c) {
  const { o, d } = aimRay();
  const dh = V3(d.x, 0, d.z); if (dh.lengthSq() < 0.01) dh.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)); dh.normalize();
  const hit = castRay(o, d, 60, c, false);
  let tx = o.x + d.x * 40, tz = o.z + d.z * 40;
  if (hit && hit.point) { tx = hit.point.x - dh.x * 1.2; tz = hit.point.z - dh.z * 1.2; }
  const ty = groundAt(tx, tz, hit && hit.point ? hit.point.y + 0.5 : c.pos.y + 10);
  if (!isFinite(ty) || (mode === 'lava' && lava && lava.on && ty < lavaY + 0.2)) { banner('Ahí no se puede poner un portal', 1.2); return false; }
  const from = V3(c.pos.x + Math.sin(c.yaw) * 0.45, c.pos.y + 1.35, c.pos.z + Math.cos(c.yaw) * 0.45), ry = Math.atan2(dh.x, dh.z);
  const A = c.portalA && gprops.includes(c.portalA) && !c.portalA.to ? c.portalA : null;
  if (!A) {
    const P = addProp({ type: 'portal', x: tx, y: ty, z: tz, to: null, r: 1.0, life: 60, mesh: portalMesh(tx, ty, tz, ry, PORTAL_C[0]), owner: c });
    c.portalA = P;
    GX.fx.beam(from, V3(tx, ty + 1.2, tz), PORTAL_C[0], 0.05, 0.3);
    banner('Portal naranja listo', 1.6, '', 'Tirá otra vez para poner el azul');
    return true;
  }
  if (Math.hypot(tx - A.x, tz - A.z) < 4) { banner('Muy cerca del portal naranja', 1.2); return false; }
  const B = addProp({ type: 'portal', x: tx, y: ty, z: tz, to: { x: A.x, y: A.y, z: A.z }, r: 1.0, life: 30, mesh: portalMesh(tx, ty, tz, ry, PORTAL_C[1]), owner: c });
  A.to = { x: B.x, y: B.y, z: B.z }; A.life = 30; c.portalA = null;
  GX.fx.beam(from, V3(tx, ty + 1.2, tz), PORTAL_C[1], 0.05, 0.3);
  banner('¡Portales conectados!', 1.6, '', 'Entrás por uno y salís por el otro, ida y vuelta (30 s)');
  return true;
}
/* --- Nube Saltarina: plataforma que sube (usa el mismo suelo que las balsas) --- */
function cloudUp(c) {
  const g = new THREE.Group(), M = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, transparent: true, opacity: 0.96 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, s = new THREE.Mesh(SPH, M), r = i === 0 ? 0 : rand(0.8, 1.3); s.position.set(Math.cos(a) * r, -0.1 + rand(-0.1, 0.15), Math.sin(a) * r); s.scale.set(rand(0.75, 1.05), rand(0.45, 0.6), rand(0.75, 1.05)); s.castShadow = true; g.add(s); }
  const base = c.onGround ? c.pos.y : groundAt(c.pos.x, c.pos.z, c.pos.y) , R = { cloud: true, x: c.pos.x, z: c.pos.z, r: 1.8, r2: 1.75 ** 2, vx: 0, vz: 0, base, top: Math.max(base, c.pos.y - 0.2), y0: Math.max(base, c.pos.y - 0.2), t: 0, life: 15, mesh: g, fall: 0 };
  world.add(g); rafts.push(R);
  GX.fx.puff(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 0xffffff, 3, 1, 0.4, 0.6);
  return true;
}
function updateClouds(dt) {
  for (let i = rafts.length - 1; i >= 0; i--) {
    const R = rafts[i]; if (!R.cloud) continue;
    R.t += dt; R.life -= dt;
    R.top = R.y0 + Math.min(9, R.t * 2.6) + Math.sin(R.t * 2) * 0.08 - (R.life < 2 ? (2 - R.life) * 1.5 : 0);
    R.mesh.position.set(R.x, R.top - 0.25, R.z); R.mesh.children.forEach((s) => (s.material.opacity = Math.min(0.96, Math.max(0, R.life / 2))));
    if (R.life <= 0) { if (R.mesh.parent) R.mesh.parent.remove(R.mesh); rafts.splice(i, 1); }
  }
}
/* --- Nube de Colores (humo que esconde) --- */
const BUBBLE_C = [0x9fe8ff, 0xffb8f0, 0xb8ffd8, 0xfff2a6, 0xc8b8ff, 0xffffff];
function smokeAt(c, bubbles = false) {
  const {x,y,z}=c.pos;
  // Mantener los cinco sorteos originales por capa en toda calidad.
  const seeds=Array.from({length:16},()=>({
    a:rand(0,6.28),r:rand(0,4.5),h:rand(.8,3.5),d:rand(1.6,2.8),v:rand(.2,.6)
  }));
  const g=GX.makeMist(seeds,bubbles ? BUBBLE_C : SMOKE_CL,bubbles);
  g.position.set(x,y,z);
  addProp({ type: 'smoke', x, y, z, r: 6.5, life: 12, mesh: g });
  return true;
}
function inSmoke(c) { for (const P of gprops) if (P.type === 'smoke' && Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < P.r && Math.abs(c.pos.y - P.y) < 6) return true; return false; }
/* --- Charco de Miel --- */
function honeyThrow(c, dir = 1) {
  const f = fwd(c, 5.5 * dir), x = c.pos.x + f.x, z = c.pos.z + f.z, y = groundAt(x, z, c.pos.y);
  if (Math.abs(y - c.pos.y) > 4) return false;
  const g = new THREE.Group(); g.position.set(x, y + 0.03, z);
  const d0 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.05, 30), HONEY_M); g.add(d0);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(SPH, HONEY_M); const a = rand(0, 6.28), r = rand(1.6, 2.9); b.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); b.scale.set(rand(0.4, 0.8), 0.06, rand(0.4, 0.8)); g.add(b); }
  g.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
  addProp({ type: 'honey', x, y, z, r: 2.7, life: 22, mesh: g, owner: c });
  GX.fx.puff(V3(x, y + 0.3, z), 0xe8a020, 2, 0.4, 0.3, 0.4);
  return true;
}
/* --- Cáscara de Banana --- */
function dropBanana(c) {
  const f = fwd(c, -1.3), x = c.pos.x + f.x, z = c.pos.z + f.z, y = groundAt(x, z, c.pos.y);
  const g = new THREE.Group(); g.position.set(x, y + 0.05, z); g.rotation.y = rand(0, 6.28);
  const M = new THREE.MeshStandardMaterial({ color: 0xf2d23a, roughness: 0.55 });
  const peel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16, Math.PI * 0.9), M); peel.rotation.x = Math.PI / 2; g.add(peel);
  for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), M); p.scale.set(0.5, 0.15, 1.6); p.position.set(Math.cos(i * 2.1) * 0.2, 0, Math.sin(i * 2.1) * 0.2); p.rotation.y = i * 2.1; g.add(p); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  addProp({ type: 'banana', x, y, z, r: 0.85, life: 60, mesh: g, owner: c });
  return true;
}
function slip(t) {
  t.frozenT = Math.max(t.frozenT, 1.1); t.slipT = 1.1; t.vel.y = Math.max(t.vel.y, 4.5); t.onGround = false;
  const f = fwd(t, 6); t.kb.x += f.x; t.kb.z += f.z;
  if (volAt(t.pos) > 0.05) sTone(900, 0.4, 0.06 * volAt(t.pos), 'sine', 200);
  if (t.isPlayer) banner('¡Resbalaste con una banana!', 1.3);
}
/* --- Soplador --- */
function blow(c, dir = 1) {
  const yaw = c.yaw + (dir < 0 ? Math.PI : 0), dx = Math.sin(yaw), dz = Math.cos(yaw);
  for (const t of everyone) {
    if (t === c || immune(t) || friendly(c, t)) continue;
    const vx = t.pos.x - c.pos.x, vz = t.pos.z - c.pos.z, L = Math.hypot(vx, vz); if (L > 12 || L < 0.3 || Math.abs(t.pos.y - c.pos.y) > 4) continue;
    if ((vx * dx + vz * dz) / L < 0.62) continue;
    const k = 1 - L / 14; t.kb.x += dx * 19 * k; t.kb.z += dz * 19 * k; if (t.onGround) { t.vel.y = Math.max(t.vel.y, 4.5); t.onGround = false; }
    if (t.decoy) popDecoy(t, c);
    if (t.isPlayer) banner('¡Un ventarrón!', 1);
  }
  for (let i = 1; i <= 6; i++) GX.fx.puff(V3(c.pos.x + dx * i * 1.8, c.pos.y + 1.1, c.pos.z + dz * i * 1.8), 0xeef6ff, 1 + i * 0.35, 0.2, 0.5, 0.5);
  for (const P of gprops) if (P.type === 'smoke' && Math.hypot(P.x - c.pos.x - dx * 6, P.z - c.pos.z - dz * 6) < 8) P.life = Math.min(P.life, 1);
  return true;
}
/* --- Teletransportador --- */
function teleport(c, dir = 1) {
  const yaw = c.yaw + (dir < 0 ? Math.PI : 0), d = V3(Math.sin(yaw), 0, Math.cos(yaw)), o = V3(c.pos.x, c.pos.y + 1.2, c.pos.z);
  const hit = castRay(o, d, 27, c, false); let L = hit && hit.point ? Math.max(0, hit.t - 1.4) : 26;
  for (; L > 3; L -= 3) {
    const x = c.pos.x + d.x * L, z = c.pos.z + d.z * L, y = groundAt(x, z, c.pos.y + 2);
    if (y > c.pos.y + 3.5 || (mode === 'lava' && lava && lava.on && y < lavaY + 0.3)) continue;
    GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 26, 0xc08aff, 4, 0.08, 1, 0.5);
    c.pos.set(x, y, z); c.vel.set(0, 0, 0); c.onGround = true; c.state = 'ground'; c.nav = null;
    GX.fx.sparks(V3(x, y + 1, z), 30, 0xc08aff, 4, 0.08, 1, 0.6); GX.fx.ring(V3(x, y + 0.1, z), 2.4, 0xc08aff, 0.4);
    return true;
  }
  return false;
}
/* --- Escalera Plegable --- */
function foldStairs(c) {
  const sx = Math.sin(c.yaw), sz = Math.cos(c.yaw);
  const fx = Math.abs(sx) > Math.abs(sz) ? Math.sign(sx) : 0, fz = fx ? 0 : Math.sign(sz) || 1;
  let cx = Math.floor(c.pos.x / G), cz = Math.floor(c.pos.z / G), y = c.pos.y - 0.12, n = 0;
  for (let k = 0; k < 4; k++) { cx += fx; cz += fz; if (placeRampAt(cx, cz, fx, fz, y, 0)) n++; y += 4; }
  return n > 0;
}
/* --- Brújula del Tesoro --- */
function compassTarget(c) {
  if (mode === 'tesoro' && tesoro) {
    if (tesoro.clues && !tesoro.dug && (c.isPlayer || tesoro.hunters.has(c))) { const q = (c.clue || 0) < 3 ? tesoro.clues[c.clue || 0] : tesoro.X; return { x: q.x, y: q.y, z: q.z, n: (c.clue || 0) < 3 ? 'la próxima pista' : 'la X' }; }
    if (tesoro.gran && tesoro.gran.alive) return { x: tesoro.gran.x, y: tesoro.gran.y, z: tesoro.gran.z, n: 'el Gran Tesoro' };
  }
  let best = null, bd = 1e9;
  for (const ch of chests) { if (ch.open || ch.falling || ch.locked) continue; const d = Math.hypot(ch.x - c.pos.x, ch.z - c.pos.z); if (d < bd) { bd = d; best = ch; } }
  return best ? { x: best.x, y: best.y, z: best.z, n: 'el cofre más cercano' } : null;
}
function useCompass(c) {
  const T = compassTarget(c); if (!T) return false;
  c.compT = GADGETS.brujula.dur * abilK(c, 'objetos'); c.compTgt = T;
  if (c.isPlayer) { banner(`La brújula marca ${T.n}`, 1.6); if (!compassPillar) { compassPillar = new THREE.Mesh(PILLAR, PILLAR_GOLD); compassPillar.scale.set(0.55, 40, 0.55); compassPillar.renderOrder = 2; world.add(compassPillar); } compassPillar.position.set(T.x, T.y, T.z); compassPillar.visible = true; }
  else if (c.ai) goalTo(c.ai, T.x, T.z, T.y, 'brujula', null, 20);
  return true;
}
/* --- Muro de Gelatina --- */
function jellyWall(c, dir = 1) {
  const yaw = c.yaw + (dir < 0 ? Math.PI : 0), sx = Math.sin(yaw), sz = Math.cos(yaw), alongX = Math.abs(sz) >= Math.abs(sx);
  const cx = c.pos.x + sx * 3, cz = c.pos.z + sz * 3, y = groundAt(cx, cz, c.pos.y);
  if (Math.abs(y - c.pos.y) > 3) return false;
  const hw = 1.9, ht = 0.35, H = 2.7;
  const s = { kind: 'box', minX: cx - (alongX ? hw : ht), maxX: cx + (alongX ? hw : ht), minZ: cz - (alongX ? ht : hw), maxZ: cz + (alongX ? ht : hw), minY: y - 0.3, maxY: y + H, res: null, hp: Infinity, jelly: true };
  const m = new THREE.Mesh(PBOX, GEL_M); m.position.set(cx, y + H / 2 - 0.15, cz); m.scale.set(s.maxX - s.minX, H + 0.3, s.maxZ - s.minZ); m.castShadow = true; m.updateMatrixWorld(true);
  addSolid(s, [m]); camAdd(m);
  addProp({ type: 'jelly', x: cx, y, z: cz, life: 18, mesh: m, solid: s, sx: m.scale.x, sz: m.scale.z });
  GX.fx.puff(V3(cx, y + 1, cz), 0x8aff9a, 2.4, 0.6, 0.3, 0.4);
  return true;
}
/* --- Reloj de Arena --- */
function timeBubble(c) {
  const m = new THREE.Mesh(SPH, TIME_M); m.scale.setScalar(14); m.position.set(c.pos.x, c.pos.y + 1, c.pos.z);
  addProp({ type: 'time', x: c.pos.x, y: c.pos.y, z: c.pos.z, r: 14, life: GADGETS.reloj.dur * abilK(c, 'objetos'), mesh: m, owner: c });
  GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 14, 0xffc860, 0.8, true);
  return true;
}

function useNewGadget(c, type, G0) {
  const k = 1, dir = c._gDir || 1; /* G0.dur ya viene con la habilidad Batería Extra */
  c._gDir = 0;
  switch (type) {
    case 'hielo': iceRay(c); c._gT = null; return true;
    case 'trampolin': return placeTramp(c);
    case 'portal':
      if (!c.isPlayer) { const ok = placePortals(c); if (ok) { const it = c.inv.find((i) => i && i.type === 'portal'); if (it) it.uses = 1; } return ok; }
      return shootPortal(c);
    case 'nube': return cloudUp(c);
    case 'iman': c.magT = G0.dur * k; return true;
    case 'globos': c.fly = { kind: 'globos', t: G0.dur * k, dur: G0.dur * k }; c.grap = null; c.state = 'ground'; c.h.glider.visible = false; if (c.onGround) { c.vel.y = 3; c.onGround = false; } return true;
    case 'humo': return smokeAt(c);
    case 'miel': return honeyThrow(c, dir);
    case 'banana': return dropBanana(c);
    case 'soplador': return blow(c, dir);
    case 'paraguas': c.umbT = G0.dur * k; return true;
    case 'hongo': c.smallT = G0.dur * k; GX.fx.puff(V3(c.pos.x, c.pos.y + 0.6, c.pos.z), 0xff6a6a, 1.6, 0.8, 0.3, 0.4); return true;
    case 'botas': c.bootT = G0.dur * k; return true;
    case 'teletransporte': return teleport(c, dir);
    case 'escalera': return foldStairs(c);
    case 'brujula': return useCompass(c);
    case 'patineta': c.hoverT = G0.dur * k; c.swimming = false; if (c.onGround) c.vel.y = 3; return true;
    case 'bateria': if (mode === 'br') { c.luz = Math.min(LUZ_CAP, (c.luz || 0) + 45); if (c.isPlayer) dmgNumber(V3(c.pos.x, c.pos.y + 2, c.pos.z), '+45 luz', 'heal'); } else c.turboT = Math.max(c.turboT, 4); GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 30, 0x6ff7ff, 3, 0.08, 1, 0.6); return true;
    case 'gelatina': return jellyWall(c, dir);
    case 'reloj': return timeBubble(c);
    case 'tornado': return throwTornado(c);
    case 'vallas': return shootHurdle(c);
    case 'jabon': return soapAt(c);
    case 'cohete': c.fly = { kind: 'cohete', t: 8, dur: 8 }; c.grap = null; c.vel.y = 14; c.onGround = false; c.state = 'ground'; c.h.glider.visible = false; c.glideAuto = true; if (c.isPlayer) banner('¡Cohete!', 1.4, '', '8 s de vuelo · Espacio para subir · Shift para ir más rápido'); GX.fx.sparks(V3(c.pos.x, c.pos.y + 0.3, c.pos.z), 30, 0xff9a2a, 8, 0.15, -6, 0.6); GX.fx.puff(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 0xd8d0c0, 2, 1.2, 0.4, 0.5); return true;
    case 'aspiradora': c.vacT = G0.dur; return true;
    case 'camaleon': c.chamT = G0.dur; GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 20, 0x7ae07a, 3, 0.1, 1, 0.6); return true;
    case 'burbujas': return smokeAt(c, true);
    case 'pogo': c.pogoT = G0.dur; c.pogoN = 0; return true;
    case 'linterna': c.lightT = G0.dur; return true;
    case 'silbato': return dizzyWhistle(c);
    case 'sorpresa': { const it = gadgetOfRarity(weighted([0.15, 0.3, 0.3, 0.17, 0.08])); spawnLoot(it, c.pos.x + Math.sin(c.yaw) * 1.4, c.pos.z + Math.cos(c.yaw) * 1.4, c.pos.y); if (coinF) burst(coinF, c.pos.x, c.pos.y, c.pos.z, 6, 1, 1.6); GX.fx.sparks(V3(c.pos.x, c.pos.y + 1.2, c.pos.z), 30, 0xffd23f, 5, 0.12, 2, 0.6); if (c.isPlayer) banner(`¡Sorpresa: ${GADGETS[it.type].n}!`, 1.6, '', 'Está en el piso, agarralo con E'); return true; }
    case 'puente': return rainbowBridge(c);
    case 'rebobinar': return rewind(c);
    case 'pelota': return throwBall(c);
    case 'remolino': return confettiWave(c);
    case 'gigante': c.bigT = G0.dur; c.frozenT = 0; c.iceT = 0; if (c.isPlayer) { banner('¡GIGANTE!', 1.8, 'rqb', '12 s enorme'); sfxMythic(); } GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 5, 0xff5cf0, 0.6, true); return true;
    case 'ventisca': return blizzard(c);
    case 'libros': return layBookEgg(c);
    case 'lunar': return startMoonRay(c);
    case 'balde':
      if (mode === 'br') { c.luz = Math.min(LUZ_CAP, (c.luz || 0) + 25); if (c.isPlayer) dmgNumber(V3(c.pos.x, c.pos.y + 2, c.pos.z), '+25 luz', 'heal'); } else c.turboT = Math.max(c.turboT, 2.5);
      GX.fx.sparks(V3(c.pos.x, c.pos.y + 1.2, c.pos.z), 24, 0x7fd8ff, 2.5, 0.08, 1, 0.6); GX.fx.ring(V3(c.pos.x, c.pos.y + 0.1, c.pos.z), 1.6, 0x7fd8ff, 0.4, true);
      if (volAt(c.pos) > 0.05) [520, 660, 820].forEach((f, i) => sTone(f, 0.12, 0.05 * volAt(c.pos), 'sine', f * 1.3, i * 0.08));
      return true;
    case 'antigravedad': c.agT = G0.dur; GX.fx.ring(V3(c.pos.x, c.pos.y + 0.1, c.pos.z), 3, 0xb48aff, 0.6, true); if (c.onGround) { c.vel.y = 8; c.onGround = false; } return true;
    case 'estrella': c.starT = G0.dur; c.escT = Math.max(c.escT, G0.dur); c.frozenT = 0; c.iceT = 0; if (c.isPlayer) { banner('¡ESTRELLA PRISMA!', 2, 'rqb', '10 s imparable'); sfxMythic(); } GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 50, 0xff5cf0, 10, 0.2, 4, 1); return true;
  }
  return newItemUse(c, type, G0);
}

/* timers y efectos por personaje (los llama timers) */
function gadgetTimers(c, dt) {
  for (const k of ['iceT', 'magT', 'umbT', 'smallT', 'bootT', 'hoverT', 'compT', 'slowT', 'honeyT', 'slipT', 'portCd', 'jellyCd', 'agT', 'starT', 'tornCd', 'vacT', 'chamT', 'pogoT', 'lightT', 'bigT', 'soapCd']) if (c[k] > 0) c[k] = Math.max(0, c[k] - dt);
  if (c.slipT > 0) c.yaw += dt * 13;
  /* rastro para el Rebobinador (cada 0,25 s, unos 6 s) */
  c.trT = (c.trT || 0) - dt;
  if (c.trT <= 0 && c.alive && c.state === 'ground') { c.trT = 0.25; (c.trail || (c.trail = [])).push([c.pos.x, c.pos.y, c.pos.z]); if (c.trail.length > 24) c.trail.shift(); }
  /* pogo: rebota solo */
  if (c.pogoT > 0 && c.onGround && c.state === 'ground' && !c.swimming && c.frozenT <= 0) { c.pogoN = Math.min(6, (c.pogoN || 0) + 1); c.vel.y = 9 + c.pogoN * 1.4; c.onGround = false; GX.fx.puff(V3(c.pos.x, c.pos.y + 0.1, c.pos.z), 0xd8d0c0, 0.6, 0.5, 0.2, 0.3); }
  /* camaleón: quieto = casi invisible */
  if (c.chamT > 0 || c.chamOn) { const on = c.chamT > 0 && c.stillT > 0.4 && c.capaT <= 0; if (on !== !!c.chamOn) { c.chamOn = on; GX.setHolo(c.h, on || c.capaT > 0); } }
  if (c.compT > 0 && c.compTgt && Math.hypot(c.compTgt.x - c.pos.x, c.compTgt.z - c.pos.z) < 3) c.compT = 0;
  if (c.isPlayer && compassPillar) compassPillar.visible = c.compT > 0;
  if (c.umbT > 0 && !c.onGround && c.vel.y < -2.6 && c.state === 'ground' && !c.fly) c.vel.y = -2.6;
}
/* adornos que siguen al personaje: hielo, globos, paraguas, patineta, tamaño */
function gadgetVisuals(c, dt) {
  const H = c.h; if (!H) return;
  if (c.ice) { const on = c.iceT > 0 && c.alive; if (!on && c.ice.visible) { c.ice.visible = false; GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 24, 0xcff6ff, 4, 0.08, -6, 0.6); } if (on) c.ice.scale.setScalar(Math.min(1, c.ice.scale.x + dt * 6)); }
  const sc = (c.bigT > 0 ? 2.2 : c.smallT > 0 ? 0.45 : 1) * SIZE_K; if (Math.abs(H.root.scale.x - sc) > 0.01) H.root.scale.setScalar(lerp(H.root.scale.x, sc, Math.min(1, dt * 6)));
  const bal = c.fly && c.fly.kind === 'globos' && c.alive;
  if (bal && !c.balG) {
    c.balG=GX.makeBalloons();
    c.balG.position.set(0,H.bodyK==='m' ? 1.389 : 1.495,-.284);
    H.root.add(c.balG);
  }
  if (c.balG) c.balG.visible=!!bal;
  if (bal) {
    // La hebilla no se desplaza. El racimo se rezaga al cambiar de rumbo.
    const rot=c.balG.children[0].rotation, sn=Math.sin(c.yaw), cs=Math.cos(c.yaw);
    const fwd=sn*c.vel.x+cs*c.vel.z, lateral=cs*c.vel.x-sn*c.vel.z;
    const k=1-Math.exp(-dt*4.6), t=time+c.id;
    rot.x=lerp(rot.x,clamp(-.021*fwd,-.28,.075)+.038*Math.sin(t*2.3),k);
    rot.z=lerp(rot.z,clamp(.022*lateral,-.28,.28)+.054*Math.cos(t*1.87),k);
    rot.y=.11*Math.sin(t*1.31);
  }
  const umb = c.umbT > 0 && !c.onGround && c.alive;
  if (umb && !c.umbG) {
    const fabric = pick([0xb7372b, 0x245995, 0xd89c23]);
    const g = new THREE.Mesh(GX.itemGeo({ kind: 'g', type: 'paraguas', fabric }), GX.M.weapon);
    g.scale.setScalar(5.5); g.position.set(.32,2.16,.21);
    g.castShadow = g.receiveShadow = true;
    c.umbG = g; H.root.add(g);
  }
  if (c.umbG) c.umbG.visible = umb;
  const heli = !!(c.fly && c.fly.kind === 'ventilador' && c.alive);
  if (heli && !c.heliG) { c.heliG = GX.makeHelice(); c.heliG.position.y = 2.02; H.root.add(c.heliG); }
  if (c.heliG) { c.heliG.visible = heli; if (heli) c.heliG.userData.blades.rotation.y += dt * 38; }
  const hov = c.hoverT > 0 && c.alive;
  if (hov && !c.hovG) {
    const g = new THREE.Mesh(GX.itemGeo({ kind: 'g', type: 'patineta' }), GX.M.weapon);
    g.scale.setScalar(4.7); g.position.y = -.061;
    g.castShadow = g.receiveShadow = true;
    c.hovG = g; H.root.add(g);
  }
  if (c.hovG) { c.hovG.visible = hov; if (hov && Math.random() < dt * 18) GX.fx.sparks(V3(c.pos.x, c.pos.y - 0.3, c.pos.z), 2, 0x46f2e2, 1, 0.08, -3, 0.3); }
}
/* el mundo: trampolines, portales, charcos, bananas, humo, gelatina y relojes */
function updateGadgetsWorld(dt) {
  updateClouds(dt);
  for (let i = gprops.length - 1; i >= 0; i--) {
    const P = gprops[i]; P.life -= dt;
    if (P.type === 'tramp') {
      P.k = Math.max(0, P.k - dt * 4); P.mat.position.y = 0.55 - Math.sin(P.k * Math.PI) * 0.25;
      for (const c of everyone) {
        if (!c.alive || c.state === 'blimp' || c.vel.y > 2) continue;
        if (Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < P.r && c.pos.y > P.y - 0.7 && c.pos.y < P.y + 0.9) {
          c.vel.y = 24 * (c.abil && c.abil.k === 'salto' ? 1 + c.abil.v * 0.5 : 1); c.onGround = false; c.state = 'ground'; c.glideAuto = true; P.k = 1;
          if (volAt(c.pos) > 0.05) sTone(180, 0.35, 0.1 * volAt(c.pos), 'sine', 700);
          GX.fx.ring(V3(P.x, P.y + 0.05, P.z), 2, 0x6ff7ff, 0.4, true);
        }
      }
    } else if (P.type === 'portal') {
      P.mesh.children[1].rotation.z += dt * 2; P.mesh.children[0].scale.setScalar(1 + Math.sin(time * 5) * 0.04);
      for (const c of everyone) {
        /* solo entra el que puso los portales */
        if (!P.to || !c.alive || c.state === 'blimp' || c.portCd > 0 || (P.owner && c !== P.owner)) continue;
        if (Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < P.r && Math.abs(c.pos.y - P.y) < 1.8) {
          const T = P.to, a = Math.atan2(T.x - P.x, T.z - P.z);
          c.pos.set(T.x + Math.sin(a) * 1.8, T.y + 0.1, T.z + Math.cos(a) * 1.8); c.vel.set(0, 0, 0); c.portCd = 1.6; c.nav = null;
          GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 24, 0x3aa8ff, 4, 0.08, 1, 0.5);
          if (c.isPlayer) banner('¡Portal!', 0.9);
        }
      }
    } else if (P.type === 'honey') {
      for (const c of everyone) if (c !== P.owner && !immune(c) && c.onGround && Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < P.r && Math.abs(c.pos.y - P.y) < 1.2) c.honeyT = 0.3;
    } else if (P.type === 'banana') {
      for (const c of everyone) if (c !== P.owner && !immune(c) && c.onGround && Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < P.r && Math.abs(c.pos.y - P.y) < 1) { slip(c); P.life = 0; break; }
    } else if (P.type === 'smoke') {
      GX.updateMist(P.mesh,dt,P.life);
    } else if (P.type === 'jelly') {
      const s = P.solid, w = Math.sin(time * 9) * 0.03; P.mesh.scale.x = P.sx * (1 + w); P.mesh.scale.z = P.sz * (1 - w);
      for (const c of everyone) {
        if (!c.alive || c.jellyCd > 0 || c.pos.y > s.maxY - 0.4 || c.pos.y + 1.8 < s.minY) continue;
        const ex = 0.75, inX = c.pos.x > s.minX - ex && c.pos.x < s.maxX + ex, inZ = c.pos.z > s.minZ - ex && c.pos.z < s.maxZ + ex; if (!inX || !inZ) continue;
        const dl = c.pos.x - s.minX, dr = s.maxX - c.pos.x, db = c.pos.z - s.minZ, df = s.maxZ - c.pos.z, m = Math.min(Math.abs(dl), Math.abs(dr), Math.abs(db), Math.abs(df));
        const nx = m === Math.abs(dl) ? -1 : m === Math.abs(dr) ? 1 : 0, nz = nx ? 0 : m === Math.abs(db) ? -1 : 1;
        if (c.vel.x * nx + c.vel.z * nz > -0.8 && c.kb.x * nx + c.kb.z * nz > -0.8) continue;
        c.kb.x += nx * 13; c.kb.z += nz * 13; if (c.onGround) { c.vel.y = 7; c.onGround = false; } c.jellyCd = 0.6;
        if (volAt(c.pos) > 0.05) sTone(260, 0.25, 0.08 * volAt(c.pos), 'sine', 520);
      }
    } else if (P.type === 'time') {
      P.mesh.position.set(P.owner.pos.x, P.owner.pos.y + 1, P.owner.pos.z); P.x = P.owner.pos.x; P.z = P.owner.pos.z; P.y = P.owner.pos.y;
      P.mesh.rotation.y += dt * 0.6; TIME_M.opacity = 0.1 + Math.sin(time * 4) * 0.03;
      for (const c of everyone) if (c !== P.owner && !immune(c) && !friendly(P.owner, c) && Math.hypot(c.pos.x - P.x, c.pos.z - P.z) < P.r && Math.abs(c.pos.y - P.y) < 8) c.slowT = 0.3;
    }
    if (P.life <= 0) {
      detachProp(P);
      if (P.solid) { removeSolid(P.solid); GX.fx.puff(V3(P.x, P.y + 1, P.z), 0x8aff9a, 2.4, 0.6, 0.3, 0.4); }
      if (P.solids) for (const s of P.solids) removeSolid(s);
      gprops.splice(i, 1);
    }
  }
}
function gadgetSpeed(c) {
  let k = 1;
  if (c.hoverT > 0) k *= 1.7;
  if (c.honeyT > 0) k *= 0.35;
  if (c.slowT > 0) k *= 0.45;
  if (c.smallT > 0) k *= 1.05;
  if (c.starT > 0) k *= 1.45;
  if (c.bigT > 0) k *= 1.25;
  return k;
}
const jumpV = (c) => (c.bootT > 0 ? 15.5 : 9.2) * (c.agT > 0 ? 1.6 : 1) * (c.bigT > 0 ? 1.35 : 1) * (c.abil && c.abil.k === 'salto' ? 1 + c.abil.v : 1);

/* la IA usa los objetos nuevos según lo que pasa en su modo */
function botGadgets(b) {
  if (b._cardBurst > 0 && b.inv && b.useCd <= 0 && b.frozenT <= 0) { const T = b._gT || (b.ai && b.ai.chase); if (T && T.alive && enemyOK(b, T)) { b.yaw = Math.atan2(T.pos.x - b.pos.x, T.pos.z - b.pos.z); b._gT = T; b._cardBurst--; if (botUse(b, 'cartas')) return; } else b._cardBurst = 0; }
  if (!b.inv || b.frozenT > 0 || b.useCd > 0 || Math.random() > 0.35) return;
  if (b.inv.every(Boolean) && Math.random() < 0.06) { const free = ['turbo', 'impulso', 'trampolin', 'globos', 'botas', 'patineta', 'humo', 'radar', 'escudo', 'nube', 'ventilador', 'alas', 'jetpack'].filter((t) => b.inv.some((it) => it && it.type === t && !it.active)); if (free.length && botUse(b, pick(free))) return; }
  const has = (t) => b.inv.some((it) => it && it.type === t);
  const use = (t, opt = {}) => { b._gT = opt.t || null; b._gDir = opt.dir || 1; if (opt.face) b.yaw = Math.atan2(opt.face.pos.x - b.pos.x, opt.face.pos.z - b.pos.z); return botUse(b, t); };
  const near = (fn, R) => { let best = null, bd = R; for (const o of everyone) { if (o === b || !o.alive || o.state === 'blimp' || o.capaT > 0 || friendly(b, o) || (o.isClone && !o.decoy) || (o.team !== undefined && o.team === b.team) || !fn(o)) continue; const d = Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z); if (d < bd && Math.abs(o.pos.y - b.pos.y) < 6) { bd = d; best = o; } } return best ? { o: best, d: bd } : null; };
  if (b.vel.y < -12 && b.state === 'ground' && !b.fly && has('paraguas')) { use('paraguas'); return; }
  if (botNewItems(b, has, use, near)) return;
  /* objetos nuevos */
  { const thr = near((o) => (o.ai ? o.ai.chase === b : o.isPlayer) || (mode === 'esc' && b.role === 'hider' && o.role === 'seeker') || (mode === 'congelados' && o.team !== undefined && o.team !== b.team), 12);
    const crowd = near(() => true, 10);
    if (has('sorpresa')) { use('sorpresa'); return; }
    if (has('balde') && (mode === 'br' ? b.luz < 70 : thr)) { use('balde'); return; }
    if (has('libros')) { const o = near(() => true, 45); if (o) { use('libros', { face: o }); return; } }
    if (has('lunar') && !b.moon) { const o = near(() => true, 38); if (o && los(b, o)) { use('lunar', { t: o, face: o }); return; } }
    if (has('aspiradora') && b.vacT <= 0 && coinF && coinF.nearest(b.pos.x, b.pos.z, 18)) { use('aspiradora'); return; }
    if (has('rebobinar') && (b.swimming || (lava && lava.on && b.pos.y - lavaY < 1.5))) { use('rebobinar'); return; }
    if (has('cohete') && lava && lava.on && b.pos.y - lavaY < 4) { use('cohete'); return; }
    if (has('puente') && lava && lava.on && b.pos.y - lavaY < 3) { use('puente'); return; }
    if (has('pogo') && b.pogoT <= 0 && (thr || (mode === 'carrera' && Math.random() < 0.2))) { use('pogo'); return; }
    if (has('silbato') && thr && thr.d < 12) { use('silbato'); return; }
    if (has('burbujas') && thr && mode !== 'carrera') { use('burbujas'); return; }
    if (has('jabon') && thr && thr.d < 9) { use('jabon'); return; }
    if (has('pelota') && crowd && crowd.d > 3 && los(b, crowd.o)) { use('pelota', { face: crowd.o }); return; }
    if (has('camaleon') && b.chamT <= 0 && mode === 'esc' && b.role === 'hider' && b.ai && b.ai.hold) { use('camaleon'); return; }
    if (has('linterna') && b.lightT <= 0 && mode === 'esc' && b.role === 'seeker' && hs && hs.phase === 'seek') { use('linterna'); return; }
    if (has('remolino') && (thr || crowd)) { use('remolino'); return; }
    if (has('gigante') && b.bigT <= 0 && (thr || crowd || mode === 'corona')) { use('gigante'); return; } }
  /* Lanzavallas: a quien viene atrás (o al que persiguen) le ponen una valla */
  if (has('vallas') && Math.random() < 0.3) {
    const tgt = mode === 'carrera' ? near((o) => o.ring >= b.ring && !o.finishT, 22) : near((o) => (o.ai ? o.ai.chase === b : o.isPlayer) || (mode === 'esc' && b.role === 'hider' && o.role === 'seeker') || (mode === 'congelados' && o.team !== undefined && o.team !== b.team), 18);
    if (tgt && tgt.d > 4 && los(b, tgt.o)) { b._gT = tgt.o; use('vallas', { face: tgt.o }); return; }
  }
  /* SECRETO y ???: los bots también los usan */
  { const crowd = near(() => true, 11), chaser = near((o) => (o.ai ? o.ai.chase === b : o.isPlayer) || (mode === 'esc' && b.role === 'hider' && o.role === 'seeker'), 12);
    if (has('estrella') && (chaser || (mode === 'carrera' && Math.random() < 0.3))) { use('estrella'); return; }
    if (has('ventisca') && crowd && (chaser || Math.random() < 0.25)) { use('ventisca'); return; }
    if (has('tornado') && (chaser || crowd)) { const o = (chaser || crowd).o; use('tornado', { face: o }); return; }
    if (has('antigravedad') && b.agT <= 0 && (chaser || Math.random() < 0.05)) { use('antigravedad'); return; } }
  if (mode === 'esc') {
    if (b.role === 'hider') {
      const s = near((o) => o.role === 'seeker' && o.frozenT <= 0, 16);
      if (s) {
        if (has('hielo') && s.d < 22 && los(b, s.o)) { use('hielo', { t: s.o, face: s.o }); return; }
        if (s.d < 7 && has('soplador')) { use('soplador', { face: s.o }); return; }
        if (s.d < 9 && has('teletransporte')) { b.yaw = Math.atan2(b.pos.x - s.o.pos.x, b.pos.z - s.o.pos.z); use('teletransporte'); return; }
        if (s.d < 12 && has('humo')) { use('humo'); return; }
        if (s.d < 10 && has('gelatina')) { b.yaw = Math.atan2(s.o.pos.x - b.pos.x, s.o.pos.z - b.pos.z); use('gelatina'); return; }
        if (s.d < 12 && has('reloj')) { use('reloj'); return; }
        if (s.d < 10 && has('miel')) { b.yaw = Math.atan2(s.o.pos.x - b.pos.x, s.o.pos.z - b.pos.z); use('miel'); return; }
        if (has('banana') && Math.hypot(b.vel.x, b.vel.z) > 3) { use('banana'); return; }
      }
      if (has('hongo') && b.smallT <= 0 && Math.random() < 0.3) { use('hongo'); return; }
    } else {
      const t = b.ai && b.ai.chase;
      if (t && t.alive && has('hielo') && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < 20 && los(b, t)) { use('hielo', { t, face: t }); return; }
      if (t && has('reloj') && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < 10) { use('reloj'); return; }
      if (t && has('botas') && b.bootT <= 0) { use('botas'); return; }
    }
  } else if (mode === 'carrera') {
    if (race && race.phase === 'count') return;
    const ahead = near((o) => o.ring >= b.ring && !o.finishT, 18);
    if (ahead && has('hielo') && los(b, ahead.o) && Math.random() < 0.4) { use('hielo', { t: ahead.o, face: ahead.o }); return; }
    if (has('patineta') && b.hoverT <= 0) { use('patineta'); return; }
    if (has('botas') && b.bootT <= 0 && Math.random() < 0.3) { use('botas'); return; }
    if (has('banana') && near(() => true, 8)) { use('banana'); return; }
    if (has('miel') && near(() => true, 8)) { use('miel', { dir: -1 }); return; }
    if (has('reloj') && near(() => true, 9)) { use('reloj'); return; }
    if (has('teletransporte') && Math.random() < 0.2) { use('teletransporte'); return; }
  } else if (mode === 'lava' && lava && lava.on) {
    const margin = b.pos.y - lavaY;
    if (margin < 5 && !b.fly) {
      for (const t of ['nube', 'trampolin', 'globos', 'escalera', 'patineta', 'teletransporte']) if (has(t)) { if (t === 'teletransporte' && b.ai && b.ai.spot) b.yaw = Math.atan2(b.ai.spot.x - b.pos.x, b.ai.spot.z - b.pos.z); if (use(t)) return; }
    }
    if (margin > 6 && has('hielo') && Math.random() < 0.08) { const o = near(() => true, 15); if (o && los(b, o.o)) { use('hielo', { t: o.o, face: o.o }); return; } }
  } else if (mode === 'tesoro') {
    if (has('iman') && b.magT <= 0 && coinF && coinF.nearest(b.pos.x, b.pos.z, 15)) { use('iman'); return; }
    if (has('brujula') && b.compT <= 0 && Math.random() < 0.15) { use('brujula'); return; }
    if (has('hielo') && Math.random() < 0.1) { const o = near(() => true, 14); if (o && los(b, o.o)) { use('hielo', { t: o.o, face: o.o }); return; } }
    if (has('patineta') && b.hoverT <= 0 && Math.random() < 0.2) { use('patineta'); return; }
  } else if (mode === 'br') {
    if (has('bateria') && b.luz < 55) { use('bateria'); return; }
    const t = b.ai && b.ai.chase;
    if (t && t.alive && has('hielo') && Math.hypot(t.pos.x - b.pos.x, t.pos.z - b.pos.z) < 20 && los(b, t)) { use('hielo', { t, face: t }); return; }
    const th = near((o) => o.ai ? o.ai.chase === b : o.isPlayer, 10);
    if (th) { for (const g of ['humo', 'teletransporte', 'soplador', 'gelatina']) if (has(g)) { if (g === 'teletransporte') b.yaw = Math.atan2(b.pos.x - th.o.pos.x, b.pos.z - th.o.pos.z); else b.yaw = Math.atan2(th.o.pos.x - b.pos.x, th.o.pos.z - b.pos.z); if (use(g)) return; } }
    if (has('iman') && b.magT <= 0 && coinF && coinF.nearest(b.pos.x, b.pos.z, 12)) { use('iman'); return; }
    if (has('brujula') && b.compT <= 0 && Math.random() < 0.08) { use('brujula'); return; }
  }
}

/* bots con herramienta: pican árboles y piedras cuando les faltan materiales, y levantan una pared si los persiguen */
function botTools(b) {
  const ai = b.ai;
  if (ai && mode === 'esc' && b.role === 'hider' && b.alive) {
    const moving = Math.hypot(b.vel.x, b.vel.z) > 1.5;
    if (b.likesDisg === undefined) b.likesDisg = Math.random() < 0.4;
    if (!b.disg && (b.likesDisg || V.disguised) && !moving && ai.hold && Math.random() < (V.disguised ? 0.6 : 0.2)) handDisguise(b);
    else if (b.disg && b.handDisg && moving && Math.random() < 0.5) endDisguise(b);
    return;
  }
  if (!ai || !MODES[mode].build || b.frozenT > 0 || b.swimming || b.state !== 'ground' || b.fly || b.disg || !b.alive) return;
  const tot = b.mats.wood + b.mats.stone + b.mats.metal;
  const f = ai.flee && time < ai.flee.until && ai.flee.from && ai.flee.from.alive ? ai.flee.from : null;
  if (f && tot >= 10 && (b.wallCd || 0) < time && dist2(b, f) < 7 && Math.random() < 0.35) {
    const y0 = b.yaw; b.yaw = Math.atan2(f.pos.x - b.pos.x, f.pos.z - b.pos.z); placeBuild(b, 'wall'); b.yaw = y0; b.wallCd = time + 5; return;
  }
  if (tot >= 70 || ai.chase || (b.harvCd || 0) > time) return;
  let best = null, bd = 3.4;
  for (const s of nearSolids(b.pos.x, b.pos.z)) {
    if (!s.alive || !s.res || s.piece || !isFinite(s.hp)) continue;
    const sx = s.kind === 'circle' ? s.x : (s.minX + s.maxX) / 2, sz = s.kind === 'circle' ? s.z : (s.minZ + s.maxZ) / 2;
    if (s.kind !== 'circle' && Math.max(s.maxX - s.minX, s.maxZ - s.minZ) > 6) continue;
    const d = Math.hypot(sx - b.pos.x, sz - b.pos.z) - (s.r || 0.6);
    if (d < bd) { bd = d; best = { s, sx, sz }; }
  }
  if (!best) return;
  const s = best.s;
  b.yaw = Math.atan2(best.sx - b.pos.x, best.sz - b.pos.z);
  b.swingT = b.swingDur = 0.42; b.harvCd = time + 0.6;
  const PK = b.h && b.h.pick, pw = PK ? PK.pow : 1;
  s.hp -= 60 * pw;
  b.mats[s.res] = Math.min(999, b.mats[s.res] + Math.round(YIELD[s.res] * abilK(b, 'construir') * (1 + (PK ? PK.rar : 0) * 0.1)));
  if (player && dist2(b, player) < 30) sNoise(0.18, 0.06, s.res === 'wood' ? 600 : 1800);
  if (s.hp <= 0) { GX.fx.puff(V3(best.sx, b.pos.y + 1, best.sz), 0xb8a890, 3.5, 1.3, 0.6, 0.6); removeSolid(s); }
}

/* ---------- objetos SECRETO y ??? ---------- */
const STAR_COLS = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff, 0xff5cf0];
function throwTornado(c) {
  const f = fwd(c), g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.35 + i * 0.28, 0.06, 6, 20), new THREE.MeshBasicMaterial({ color: 0xd8e8f0, transparent: true, opacity: 0.55, depthWrite: false })); m.rotation.x = Math.PI / 2; m.position.y = 0.3 + i * 0.7; g.add(m); }
  g.position.set(c.pos.x + f.x * 2, c.pos.y, c.pos.z + f.z * 2); world.add(g);
  addProp({ type: 'tornado', x: g.position.x, y: c.pos.y, z: g.position.z, dx: f.x, dz: f.z, life: 4.5, mesh: g, owner: c });
  sayUse(c, '¡Tornado!');
  return true;
}
function blizzard(c) {
  let n = 0;
  for (const t of everyone) { if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy)) continue; if (Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z) < 12 && Math.abs(t.pos.y - c.pos.y) < 6) { freeze(t, c, 3); n++; } }
  for (let i = 0; i < 3; i++) GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2 + i * 0.4, c.pos.z), 12, 0x9fe8ff, 0.7 + i * 0.15, true);
  GX.fx.sparks(V3(c.pos.x, c.pos.y + 1.5, c.pos.z), 80, 0xeaffff, 14, 0.2, 3, 1.4);
  if (c.isPlayer) banner('¡Ventisca!', 1.6, '', n ? `Congelaste a ${n}` : 'No había nadie cerca');
  return true;
}
function updateSecretGadgets(dt) {
  for (const P of gprops) {
    if (P.type !== 'tornado' || P.dead) continue;
    P.x += P.dx * 9 * dt; P.z += P.dz * 9 * dt; P.y = groundAt(P.x, P.z, P.y + 1.5);
    P.mesh.position.set(P.x, P.y, P.z); P.mesh.rotation.y += dt * 9;
    for (const t of everyone) {
      if (t === P.owner || !t.alive || t.state === 'blimp' || t.escT > 0 || (t.tornCd || 0) > 0 || friendly(P.owner, t) || (t.isClone && !t.decoy)) continue;
      if (Math.hypot(t.pos.x - P.x, t.pos.z - P.z) < 2.6 && Math.abs(t.pos.y - P.y) < 4) {
        t.vel.y = 15; t.onGround = false; t.kb.set(P.dx * 8 + rand(-3, 3), 0, P.dz * 8 + rand(-3, 3)); t.tornCd = 2; t.glideAuto = true;
        if (P.owner.isPlayer) feed(`Tu tornado levantó a ${dispName(t)}`);
        if (t.isPlayer) banner('¡Te agarró un tornado!', 1.2);
      }
    }
  }
  for (const c of everyone) {
    if (!(c.starT > 0) || !c.alive) continue;
    if (Math.random() < dt * 30) GX.fx.sparks(V3(c.pos.x, c.pos.y + rand(0.3, 1.8), c.pos.z), 2, STAR_COLS[(Math.random() * 7) | 0], 3, 0.12, 1, 0.5);
    for (const t of everyone) {
      if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy) || t.escT > 0) continue;
      const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
      if (d < 1.6 && Math.abs(t.pos.y - c.pos.y) < 2) knock(t, V3(dx / (d || 1), 0, dz / (d || 1)), 14, 6);
    }
  }
}

/* ---------- Huevo del Gigante de Libros (???): lo ponés y a los 3 s sale un gigante hecho de libros ---------- */
const GIANT_SPEED = 10.6, GIANT_CATCHES = 5;
function layBookEgg(c) {
  const f = fwd(c, 2.4), x = c.pos.x + f.x, z = c.pos.z + f.z, y = groundAt(x, z, c.pos.y);
  if (Math.abs(y - c.pos.y) > 3) return false;
  const g = GX.makeBookEgg(); g.position.set(x, y, z); g.rotation.y = c.yaw;
  addProp({ type: 'bookegg', x, y, z, life: 1e9, hatch: 3, mesh: g, owner: c });
  sayUse(c, '¡Pusiste el huevo! Sale en 3 segundos');
  if (!c.isPlayer && player && Math.hypot(player.pos.x - x, player.pos.z - z) < 60) feed(`${esc(dispName(c))} puso un huevo raro…`, false, true);
  return true;
}
function sfxGiant(p, kind) {
  const v = volAt(p); if (v < 0.03) return;
  if (kind === 'step') { sTone(55, 0.28, 0.14 * v, 'sine', 38); sNoise(0.05 * v, 0.12, 260); }
  else if (kind === 'hatch') { sNoise(0.22 * v, 0.5, 2600); [300, 220, 160].forEach((f, i) => sTone(f, 0.35, 0.1 * v, 'sawtooth', f * 0.6, i * 0.12)); }
  else if (kind === 'catch') { sNoise(0.2 * v, 0.45, 3200); sTone(700, 0.2, 0.05 * v, 'triangle', 300); }
  else if (kind === 'fall') { sNoise(0.25 * v, 0.9, 1600); sTone(120, 0.8, 0.1 * v, 'sine', 50); }
}
/* a quién puede atrapar: nadie del dueño, nadie con burbuja ni invisible, y a cada uno una sola vez */
function giantOk(Gi, t) {
  return t && t !== Gi.owner && t.alive && t.state !== 'blimp' && !(t.isClone && !t.decoy) && !friendly(Gi.owner, t) && !(t.capaT > 0) && !Gi.caught.has(t) && !((Gi.bounce.get(t) || 0) > time) && !(t.bookT > 0);
}
function hatchGiant(E) {
  const g = GX.makeBookGiant(1 + ((Math.random() * 4) | 0));
  g.position.set(E.x, E.y, E.z); g.rotation.y = E.owner.yaw; g.scale.setScalar(0.1);
  const p = V3(E.x, E.y + 1, E.z);
  GX.fx.puff(p, 0xf6f0e0, 4, 1.2, 1, 0.7); GX.fx.sparks(p, 70, 0xf6f0e0, 9, 0.14, 3, 1.2); GX.fx.ring(V3(E.x, E.y + 0.2, E.z), 7, 0xff5cf0, 0.8, true);
  sfxGiant(p, 'hatch');
  addProp({ type: 'bookgiant', x: E.x, y: E.y, z: E.z, yaw: E.owner.yaw, life: E.owner === NATURE ? 1e9 : 60, sp: E.arenaSp, mesh: g, owner: E.owner, left: E.owner === NATURE ? 1e9 : GIANT_CATCHES, grow: 0, tgt: null, retgt: 0, step: 0, lastStep: 0, idle: 0, caught: new Set(), bounce: new Map(), warned: null });
  if (E.owner.isPlayer) banner('¡Salió el Gigante de Libros!', 2, 'rqb', `Persigue a ${GIANT_CATCHES} personas`);
  else if (player && Math.hypot(player.pos.x - E.x, player.pos.z - E.z) < 70) banner('¡Un Gigante de Libros!', 2, 'rqb', '¡Corré!');
}
/* pila de libros que encierra 6 s (en los modos sin luz) */
function bookCage(t, dur) {
  t.frozenT = Math.max(t.frozenT || 0, dur); t.bookT = dur; t.fly = null; t.grap = null; t.vel.x = t.vel.z = 0; t.emote = null;
  if (t.state === 'glide') { t.state = 'ground'; t.h.glider.visible = false; }
  const g = new THREE.Group(); g.add(GX.makeBookPile());
  g.position.set(t.pos.x, t.pos.y, t.pos.z);
  addProp({ type: 'bookcage', x: t.pos.x, y: t.pos.y, z: t.pos.z, life: dur, mesh: g, t });
}
function catchByGiant(Gi, T) {
  const p = V3(T.pos.x, T.pos.y + 1.2, T.pos.z);
  if (T.decoy) { popDecoy(T, Gi.owner); Gi.tgt = null; return; }
  if (T.escT > 0) { knock(T, V3(T.pos.x - Gi.x, 0, T.pos.z - Gi.z).normalize(), 14, 6); Gi.bounce.set(T, time + 4); Gi.tgt = null; GX.fx.ring(p, 2, 0xff5cf0, 0.4); return; }
  Gi.caught.add(T); Gi.left--; Gi.tgt = null;
  GX.fx.sparks(p, 40, 0xf6f0e0, 6, 0.12, 2, 0.9); GX.fx.puff(p, 0xe8dcc0, 2.2, 0.8, 0.4, 0.5); sfxGiant(p, 'catch');
  if (mode === 'br' || mode === 'gigantes') { T.luz = 0; knockOut(T, Gi.owner === NATURE ? null : Gi.owner, 'libros'); }
  else {
    if (mode === 'congelados' && T.team !== undefined) iceUp(T, Gi.owner); else bookCage(T, 6);
    if (T.isPlayer) banner('¡Te atrapó el Gigante de Libros!', 1.8, 'rsb', '6 segundos encerrado');
    if (Gi.owner.isPlayer || T.isPlayer) feed(`El Gigante de Libros${Gi.owner.isPlayer ? '' : ' de ' + esc(dispName(Gi.owner))} atrapó a ${esc(dispName(T))}`, true, true);
  }
  if (Gi.owner.isPlayer) stats.tags++;
  if (Gi.left <= 0) giantDone(Gi);
}
function giantDone(Gi) {
  if (Gi.done) return;
  Gi.done = true; Gi.fall = 0; Gi.life = 1.6;
  GX.fx.sparks(V3(Gi.x, Gi.y + 4, Gi.z), 80, 0xf6f0e0, 8, 0.16, 3, 1.4); sfxGiant(V3(Gi.x, Gi.y + 2, Gi.z), 'fall');
  if (Gi.owner.isPlayer) feed('El Gigante de Libros se desarmó', true);
}
function stepGiant(Gi, dt) {
  const parts = Gi.mesh.userData.parts;
  if (Gi.done) {
    Gi.fall += dt; const k = Math.min(1, Gi.fall / 1.4);
    Gi.mesh.rotation.x = -k * 1.35; Gi.mesh.position.y = Gi.y - k * 1.5; Gi.mesh.scale.setScalar(Math.max(0.05, 1 - k * 0.6));
    if (Math.random() < dt * 40) GX.fx.sparks(V3(Gi.x + rand(-2, 2), Gi.y + rand(0, 4), Gi.z + rand(-2, 2)), 3, 0xf6f0e0, 4, 0.12, 3, 0.8);
    return;
  }
  if (Gi.life < 1.7) { giantDone(Gi); return; }
  parts.orbit.rotation.y += dt * 1.4;
  if (Gi.grow < 1) { Gi.grow = Math.min(1, Gi.grow + dt * 1.25); Gi.mesh.scale.setScalar(0.1 + 0.9 * (1 - (1 - Gi.grow) ** 3)); return; }
  if (!giantOk(Gi, Gi.tgt) || time > Gi.retgt) {
    let best = null, bd = Gi.owner === NATURE ? 3000 : 220;
    for (const t of everyone) { if (!giantOk(Gi, t)) continue; const d = Math.hypot(t.pos.x - Gi.x, t.pos.z - Gi.z); if (d < bd) { bd = d; best = t; } }
    Gi.tgt = best; Gi.retgt = time + 2;
    if (best && best.isPlayer && Gi.warned !== best) { Gi.warned = best; banner('¡El Gigante de Libros te persigue!', 1.8, 'rsb', 'Corré, usá un objeto o escondete'); }
  }
  const T = Gi.tgt;
  if (!T) { Gi.idle += dt; parts.armL.rotation.x = parts.armR.rotation.x = 0; if (Gi.idle > 4 && Gi.owner !== NATURE) giantDone(Gi); return; }
  Gi.idle = 0;
  const dx = T.pos.x - Gi.x, dz = T.pos.z - Gi.z, d = Math.hypot(dx, dz) || 1;
  let da = Math.atan2(dx, dz) - Gi.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
  Gi.yaw += clamp(da, -dt * 3.4, dt * 3.4);
  const sp = (Gi.sp || GIANT_SPEED) * (Math.abs(da) > 1.2 ? 0.5 : 1);
  Gi.x += Math.sin(Gi.yaw) * sp * dt; Gi.z += Math.cos(Gi.yaw) * sp * dt;
  const rr = Math.hypot(Gi.x, Gi.z), RB = WORLD / 2 - 14; if (rr > RB) { Gi.x *= RB / rr; Gi.z *= RB / rr; }
  Gi.y = lerp(Gi.y, Math.max(terrainH(Gi.x, Gi.z), WATER_Y - 1.4), Math.min(1, dt * 8));
  Gi.mesh.position.set(Gi.x, Gi.y, Gi.z); Gi.mesh.rotation.y = Gi.yaw;
  /* caminar: piernas y brazos se balancean; de cerca estira los brazos para agarrar */
  Gi.step += dt * sp * 0.62;
  const sw = Math.sin(Gi.step);
  parts.legL.rotation.x = sw * 0.5; parts.legR.rotation.x = -sw * 0.5;
  const reach = d < 14 ? -1.25 : 0;
  parts.armL.rotation.x = reach - sw * (reach ? 0.12 : 0.45); parts.armR.rotation.x = reach + sw * (reach ? 0.12 : 0.45);
  parts.body.position.y = 3.0 + Math.abs(Math.cos(Gi.step)) * 0.18; parts.body.rotation.z = sw * 0.04;
  if (Math.floor(Gi.step / Math.PI) !== Gi.lastStep) {
    Gi.lastStep = Math.floor(Gi.step / Math.PI);
    sfxGiant(V3(Gi.x, Gi.y, Gi.z), 'step');
    GX.fx.puff(V3(Gi.x + Math.cos(Gi.yaw) * (Gi.lastStep % 2 ? 0.6 : -0.6), Gi.y + 0.2, Gi.z - Math.sin(Gi.yaw) * (Gi.lastStep % 2 ? 0.6 : -0.6)), 0xc8b89a, 1.6, 0.6, 0.2, 0.35);
    if (player) { const pd = Math.hypot(player.pos.x - Gi.x, player.pos.z - Gi.z); if (pd < 40) camShake = Math.max(camShake, 0.25 * (1 - pd / 40)); }
  }
  /* los bots perseguidos se escapan como pueden */
  if (T.ai && d < 45) {
    goalTo(T.ai, T.pos.x + (dx / d) * 30, T.pos.z + (dz / d) * 30, undefined, 'move', null, 1.5); T.ai.sprint = true;
    if (Math.random() < dt * 0.6) botUse(T, 'escudo') || botUse(T, 'turbo') || botUse(T, 'teletransporte') || botUse(T, 'capa') || botUse(T, 'patineta');
  }
  if (d < 2.6 && Math.abs(T.pos.y - Gi.y) < 7.5) catchByGiant(Gi, T);
}
function updateBookGiants(dt) {
  for (const P of gprops) {
    if (P.type === 'bookegg' && P.life > 0) {
      P.hatch -= dt;
      const k = 1 - Math.max(0, P.hatch) / 3;
      P.mesh.rotation.z = Math.sin(time * (10 + k * 30)) * 0.07 * k; P.mesh.rotation.x = Math.cos(time * (9 + k * 25)) * 0.05 * k;
      if (Math.random() < dt * (4 + k * 22)) GX.fx.sparks(V3(P.x, P.y + 0.9, P.z), 3, 0xf6f0e0, 2, 0.06, 2, 0.4);
      if (P.hatch <= 0) { P.life = 0; hatchGiant(P); }
    } else if (P.type === 'bookgiant' && P.life > 0) stepGiant(P, dt);
    else if (P.type === 'bookcage' && P.life > 0) { P.mesh.position.set(P.t.pos.x, P.t.pos.y, P.t.pos.z); P.mesh.rotation.y += dt * 0.4; if (!P.t.alive) P.life = 0; }
  }
}

/* ---------- Rayo Lunar (???): levitás cargando la energía de la luna y lanzás un rayo enorme ---------- */
function startMoonRay(c) {
  if (c.moon || c.state === 'blimp' || c.swimming) return false;
  c.moon = { t: 0, charge: 1.3, tgt: c._gT && c._gT.alive ? c._gT : null };
  c.fly = { kind: 'lunar', t: 3, dur: 3, y0: c.pos.y }; c.grap = null; c.state = 'ground'; c.h.glider.visible = false; c.onGround = false; c.vel.y = Math.max(c.vel.y, 4); c.emote = null;
  const aura = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.7, 2.4), transparent: true, opacity: 0, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  world.add(aura); c.moon.aura = aura;
  const v = volAt(c.pos); if (v > 0.03) { sTone(220, 1.3, 0.07 * v, 'sine', 880); sTone(330, 1.3, 0.04 * v, 'triangle', 1320); }
  sayUse(c, '¡Rayo Lunar! Cargando…');
  return true;
}
function endMoon(c) {
  const M = c.moon; if (!M) return;
  if (M.aura) { if (M.aura.parent) M.aura.parent.remove(M.aura); M.aura.geometry.dispose(); M.aura.material.dispose(); }
  c.moon = null;
  /* después del rayo baja flotando despacio (sin paraguas) */
  if (c.fly && c.fly.kind === 'lunar') { c.fly.down = true; c.fly.t = Math.min(c.fly.t, 4); }
}
/* ayuda de puntería: la cámara va por encima del hombro; si la mira pasa cerca de alguien válido, se apunta a su centro */
function assistAim(a, range, maxOff, ok) {
  let best = null, bd = maxOff;
  for (const t of everyone) {
    if (!t.alive || t.isPlayer || t.state === 'blimp' || !ok(t)) continue;
    const vx = t.pos.x - a.o.x, vy = t.pos.y + 1 - a.o.y, vz = t.pos.z - a.o.z, k = vx * a.d.x + vy * a.d.y + vz * a.d.z;
    if (k < 2 || k > range) continue;
    const off = Math.hypot(vx - a.d.x * k, vy - a.d.y * k, vz - a.d.z * k);
    if (off < bd * (0.6 + 0.4 * k / range)) { bd = off; best = t; }
  }
  return best;
}
function fireMoonRay(c, tip) {
  let o = tip.clone(), d;
  if (c.isPlayer) { const a = aimRay(), T = assistAim(a, 80, 3.5, (t) => !friendly(c, t) && !(t.isClone && !t.decoy) && t.capaT <= 0); if (T) d = V3(T.pos.x - tip.x, T.pos.y + 1 - tip.y, T.pos.z - tip.z).normalize(); else { o = a.o; d = a.d; } }
  else { const T = c.moon.tgt; d = T && T.alive ? V3(T.pos.x - tip.x, T.pos.y + 1 - tip.y, T.pos.z - tip.z).normalize() : botAim(c).d; }
  const hit = castRay(o, d, 80, c, false);
  const end = hit && hit.point ? hit.point.clone() : o.clone().addScaledVector(d, 80);
  GX.fx.beam(tip, end, 0xbfd6ff, 0.55, 0.7); GX.fx.beam(tip, end, 0xffffff, 0.18, 0.7);
  GX.fx.boom(end, 4, 0xd8e6ff, 'wave'); GX.fx.sparks(end, 50, 0xeaf2ff, 10, 0.15, 2, 1);
  const seg = end.clone().sub(tip), L2 = Math.max(1, seg.lengthSq());
  for (let i = 1; i < 14; i++) GX.fx.sparks(tip.clone().addScaledVector(seg, i / 14), 3, 0xdfe8ff, 2, 0.08, 0, 0.6);
  let n = 0;
  for (const t of everyone) {
    if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy)) continue;
    const p = V3(t.pos.x, t.pos.y + 1, t.pos.z), u = clamp(p.clone().sub(tip).dot(seg) / L2, 0, 1);
    if (p.distanceTo(tip.clone().addScaledVector(seg, u)) > 2.4) continue;
    if (t.decoy) { popDecoy(t, c); continue; }
    if (t.escT > 0) { GX.fx.ring(p, 1.6, 0xcfe0ff, 0.4); continue; }
    n++;
    knock(t, V3(seg.x, 0, seg.z).normalize(), 26, 10);
    if (mode === 'br') {
      t.luz = Math.max(0, (t.luz || 0) - 35);
      if (c.isPlayer) dmgNumber(V3(t.pos.x, t.pos.y + 2.3, t.pos.z), '-35 luz', 'h');
      if (t.isPlayer) hurtFlash = Math.min(1, hurtFlash + 0.6);
      if (t.luz <= 0) knockOut(t, c, 'lunar');
    }
    if (t.isPlayer && t.alive) banner(`¡Te dio el Rayo Lunar de ${esc(dispName(c))}!`, 1.4);
  }
  if (c.isPlayer) { camShake = Math.max(camShake, 0.6); feed(n ? `Tu Rayo Lunar le dio a ${n}` : 'Tu Rayo Lunar no le dio a nadie', true); }
  else if (player && Math.hypot(player.pos.x - c.pos.x, player.pos.z - c.pos.z) < 80) camShake = Math.max(camShake, 0.3);
  const v = volAt(c.pos); if (v > 0.03) { sNoise(0.28 * v, 0.6, 1800); sTone(900, 0.5, 0.08 * v, 'sawtooth', 200); }
  c.recoilT = 1;
  endMoon(c);
}
function updateMoonRays(dt) {
  for (const c of everyone) {
    const M = c.moon; if (!M) continue;
    if (!c.alive || c.frozenT > 0 || !c.fly || c.fly.kind !== 'lunar') { endMoon(c); continue; }
    M.t += dt;
    const tip = GX.deviceTip(c.h, 'lunar') || V3(c.pos.x + Math.sin(c.yaw) * 0.6, c.pos.y + 1.5, c.pos.z + Math.cos(c.yaw) * 0.6);
    const k = Math.min(1, M.t / M.charge);
    M.aura.position.copy(tip); M.aura.scale.setScalar(0.12 + k * 0.5 + Math.sin(time * 30) * 0.03); M.aura.material.opacity = 0.2 + k * 0.5;
    if (Math.random() < dt * 45) { const a = rand(0, 6.28), r = 1.7 - k * 1.2; GX.fx.sparks(V3(tip.x + Math.cos(a) * r, tip.y + rand(-0.7, 0.7) * (1 - k), tip.z + Math.sin(a) * r), 1, 0xd8e6ff, 0.6, 0.06, 0, 0.3); }
    if (Math.random() < dt * 3.5) GX.fx.ring(V3(c.pos.x, c.pos.y - 0.2, c.pos.z), 2.4 - k, 0xcfe0ff, 0.5, true);
    if (M.t >= M.charge) fireMoonRay(c, tip);
  }
}

/* ---------- Lanzavallas: un rayito que deja una valla chiquita donde pega ---------- */
const HURDLE_M = { post: null, bar: null };
function shootHurdle(c) {
  const { o, d } = c.isPlayer ? aimRay() : botAim(c);
  const from = V3(c.pos.x + Math.sin(c.yaw) * 0.45, c.pos.y + 1.35, c.pos.z + Math.cos(c.yaw) * 0.45);
  let end = null, ang = c.yaw;
  if (!c.isPlayer && c._gT && c._gT.alive) {
    const t = c._gT, sp = Math.hypot(t.vel.x, t.vel.z);
    end = sp > 1 ? V3(t.pos.x + (t.vel.x / sp) * 3, t.pos.y, t.pos.z + (t.vel.z / sp) * 3) : V3((t.pos.x + c.pos.x) / 2, t.pos.y, (t.pos.z + c.pos.z) / 2);
    ang = sp > 1 ? Math.atan2(t.vel.x, t.vel.z) : c.yaw; c._gT = null;
  } else {
    const hit = castRay(o, d, 40, c, false);
    end = hit && hit.point ? hit.point.clone() : o.clone().addScaledVector(d, 26);
  }
  const gy = groundAt(end.x, end.z, Math.max(end.y, c.pos.y) + 0.5);
  if (!isFinite(gy) || Math.abs(gy - end.y) > 6) { GX.fx.beam(from, end, 0xffd23f, 0.03, 0.25); return true; }
  /* la valla queda cruzada respecto de quien la dispara */
  const ux = Math.cos(ang), uz = -Math.sin(ang), W = 2.6, H = 0.95, T = 0.22;
  const cx = end.x, cz = end.z;
  if (!HURDLE_M.post) { HURDLE_M.post = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.5 }); HURDLE_M.bar = new THREE.MeshStandardMaterial({ color: 0xff5a2a, roughness: 0.45, emissive: 0x3a0a00 }); }
  const g = new THREE.Group();
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, H, 0.1), HURDLE_M.post); p.position.set(s * W / 2, H / 2, 0); p.castShadow = true; g.add(p); const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.6), HURDLE_M.post); f.position.set(s * W / 2, 0.03, 0); g.add(f); }
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(W / 4, 0.16, 0.06), i % 2 ? HURDLE_M.post : HURDLE_M.bar); b.position.set(-W / 2 + W / 8 + i * W / 4, H - 0.1, 0); b.castShadow = true; g.add(b); }
  g.position.set(cx, gy, cz); g.rotation.y = ang; g.scale.set(1, 0.01, 1);
  const hx = Math.abs(ux) * W / 2 + Math.abs(uz) * T / 2, hz = Math.abs(uz) * W / 2 + Math.abs(ux) * T / 2;
  const solid = addSolid({ kind: 'box', minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz, minY: gy, maxY: gy + H, res: null, hp: Infinity, k: 'valla' }, []);
  addProp({ type: 'valla', x: cx, y: gy, z: cz, ux, uz, W, life: 20, mesh: g, solid, grow: 0 });
  GX.fx.beam(from, V3(cx, gy + 0.6, cz), 0xffd23f, 0.04, 0.3); GX.fx.beam(from, V3(cx, gy + 0.6, cz), 0xffffff, 0.015, 0.3);
  GX.fx.sparks(V3(cx, gy + 0.5, cz), 16, 0xffd23f, 4, 0.1, 2, 0.5);
  return true;
}
function updateHurdles(dt) {
  for (const P of gprops) {
    if (P.type !== 'valla') continue;
    if (P.grow < 1) { P.grow = Math.min(1, P.grow + dt * 6); P.mesh.scale.y = 0.01 + P.grow * 0.99; }
    if (P.life < 1.5) P.mesh.scale.y = Math.max(0.01, P.life / 1.5);
  }
  /* los bots ven la valla adelante y la saltan */
  for (const b of bots) {
    if (!b.alive || !b.onGround || b.frozenT > 0 || b.state !== 'ground') continue;
    const sp = Math.hypot(b.vel.x, b.vel.z); if (sp < 1) continue;
    const fx = b.vel.x / sp, fz = b.vel.z / sp;
    for (const P of gprops) {
      if (P.type !== 'valla') continue;
      const dx = P.x - b.pos.x, dz = P.z - b.pos.z, ahead = dx * fx + dz * fz;
      if (ahead < 0.3 || ahead > 2.2 || Math.abs(P.y - b.pos.y) > 1.5) continue;
      const side = Math.abs(dx * P.ux + dz * P.uz); if (side > P.W / 2 + 0.6) continue;
      b.wantJump = true; break;
    }
  }
}

/* ---------- más objetos ---------- */
const SOAP_M = new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.7 });
function soapAt(c) {
  const f = fwd(c, -1.6), x = c.pos.x + f.x, z = c.pos.z + f.z, y = groundAt(x, z, c.pos.y);
  if (Math.abs(y - c.pos.y) > 3) return false;
  const g = new THREE.Group(); g.position.set(x, y + 0.03, z);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.04, 30), SOAP_M));
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(rand(0.08, 0.2), 10, 8), SOAP_M); const a = rand(0, 6.28), r = rand(0, 2.6); b.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r); g.add(b); }
  addProp({ type: 'soap', x, y, z, r: 3, life: 15, mesh: g, owner: c });
  return true;
}
function dizzyWhistle(c) {
  let n = 0;
  for (const t of everyone) {
    if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy) || t.escT > 0) continue;
    if (Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z) < 15 && Math.abs(t.pos.y - c.pos.y) < 6) { t.slipT = Math.max(t.slipT || 0, 2); t.slowT = Math.max(t.slowT || 0, 2); n++; GX.fx.sparks(V3(t.pos.x, t.pos.y + 2.1, t.pos.z), 8, 0xffd23f, 1.5, 0.08, 0, 0.6); if (t.isPlayer) banner('¡Estás mareado!', 1.2); }
  }
  for (let i = 0; i < 3; i++) GX.fx.ring(V3(c.pos.x, c.pos.y + 1 + i * 0.3, c.pos.z), 15, 0xffd23f, 0.5 + i * 0.12, true);
  if (volAt(c.pos) > 0.05) sTone(1800, 0.35, 0.08 * volAt(c.pos), 'square', 900);
  if (c.isPlayer) banner('¡Fiiiiu!', 1.2, '', n ? `Mareaste a ${n}` : 'No había nadie cerca');
  return true;
}
const RAINBOW7 = [0xff5c5c, 0xffb84a, 0xfff35c, 0x5cff9a, 0x5cd8ff, 0x8a5cff, 0xff5cf0];
function rainbowBridge(c) {
  const f = fwd(c), y0 = c.pos.y - 0.12, P = [], solids = [];
  for (let i = 1; i <= 14; i++) {
    const x = c.pos.x + f.x * i * 1.15, z = c.pos.z + f.z * i * 1.15;
    const s = addSolid({ kind: 'box', minX: x - 0.85, maxX: x + 0.85, minZ: z - 0.85, maxZ: z + 0.85, minY: y0 - 0.25, maxY: y0, res: null, hp: Infinity, k: 'puente' }, []);
    solids.push(s);
    P.push([new THREE.BoxGeometry(1.7, 0.25, 1.7), GX.mtx(x, y0 - 0.125, z, 0, c.yaw, 0), RAINBOW7[i % 7]]);
  }
  const mesh = new THREE.Mesh(GX.mergeColored(P), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: 0x222222, transparent: true, opacity: 0.92 }));
  mesh.receiveShadow = true; mesh.castShadow = true;
  addProp({ type: 'bridge', x: c.pos.x, y: y0, z: c.pos.z, life: 20, mesh, solids });
  GX.fx.sparks(V3(c.pos.x + f.x * 8, y0 + 0.3, c.pos.z + f.z * 8), 40, 0xfff35c, 6, 0.12, 2, 0.8);
  return true;
}
function rewind(c) {
  const T = c.trail; if (!T || T.length < 4) return false;
  const q = T[0];
  GX.fx.puff(V3(c.pos.x, c.pos.y + 1, c.pos.z), 0xb48aff, 2, 1, 0.3, 0.5);
  c.pos.set(q[0], q[1] + 0.1, q[2]); c.vel.set(0, 0, 0); c.kb.set(0, 0, 0); c.onGround = false; c.state = 'ground'; c.trail = [];
  GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 2.4, 0xb48aff, 0.5, true);
  if (c.isPlayer) banner('Rebobinado', 1);
  return true;
}
function throwBall(c) {
  const f = fwd(c), m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), new THREE.MeshStandardMaterial({ color: pick(RAINBOW7), roughness: 0.35 }));
  m.castShadow = true;
  const P = addProp({ type: 'ball', x: c.pos.x + f.x, y: c.pos.y + 1.4, z: c.pos.z + f.z, vx: f.x * 17, vy: 5, vz: f.z * 17, life: 6, mesh: m, owner: c, hit: new Set() });
  m.position.set(P.x, P.y, P.z);
  return true;
}
function confettiWave(c) {
  for (const t of everyone) {
    if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy) || t.escT > 0) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d < 15 && Math.abs(t.pos.y - c.pos.y) < 6) { knock(t, V3(dx / (d || 1), 0, dz / (d || 1)), 18, 9); t.slipT = Math.max(t.slipT || 0, 1.5); }
  }
  for (let i = 0; i < 7; i++) { GX.fx.sparks(V3(c.pos.x, c.pos.y + 1.2, c.pos.z), 30, RAINBOW7[i], 14, 0.16, 3, 1.4); }
  GX.fx.ring(V3(c.pos.x, c.pos.y + 0.3, c.pos.z), 15, 0xff5cf0, 0.8, true);
  if (c.isPlayer) banner('¡Remolino de confeti!', 1.6);
  return true;
}
function updateMoreGadgets(dt) {
  for (const P of gprops) {
    if (P.type === 'soap') {
      for (const t of everyone) {
        if (t === P.owner || !t.alive || !t.onGround || t.state !== 'ground' || t.escT > 0 || (t.soapCd || 0) > 0 || (t.isClone && !t.decoy)) continue;
        if (Math.hypot(t.pos.x - P.x, t.pos.z - P.z) < P.r && Math.abs(t.pos.y - P.y) < 1) { t.soapCd = 2.5; t.slipT = 1.2; const sp = Math.hypot(t.vel.x, t.vel.z) || 1; t.kb.x += (t.vel.x / sp) * 9; t.kb.z += (t.vel.z / sp) * 9; if (t.isPlayer) banner('¡Patinaste en el jabón!', 1.1); }
      }
    } else if (P.type === 'ball') {
      P.vy -= 20 * dt; P.x += P.vx * dt; P.y += P.vy * dt; P.z += P.vz * dt;
      const g = groundAt(P.x, P.z, P.y + 0.5);
      if (P.y - 0.32 < g) { P.y = g + 0.32; P.vy = Math.abs(P.vy) * 0.7; P.vx *= 0.9; P.vz *= 0.9; }
      P.mesh.position.set(P.x, P.y, P.z); P.mesh.rotation.x += dt * 8;
      for (const t of everyone) {
        if (t === P.owner || P.hit.has(t) || !t.alive || t.state === 'blimp' || t.escT > 0 || (t.isClone && !t.decoy) || friendly(P.owner, t)) continue;
        if (Math.hypot(t.pos.x - P.x, t.pos.z - P.z) < 0.9 && P.y > t.pos.y - 0.2 && P.y < t.pos.y + 2) { P.hit.add(t); const sp = Math.hypot(P.vx, P.vz) || 1; knock(t, V3(P.vx / sp, 0, P.vz / sp), 11, 4); P.vx *= -0.5; P.vz *= -0.5; if (t.isPlayer) banner('¡Pelotazo!', 0.9); }
      }
    } else if (P.type === 'bridge' && P.life < 2) P.mesh.material.opacity = Math.max(0, P.life / 2) * 0.92;
  }
  for (const c of everyone) {
    if (!c.alive) continue;
    /* linterna: los escondidos que tenés adelante brillan */
    if (c.isPlayer && c.lightT > 0) {
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      for (const t of everyone) {
        if (t === c || !t.alive || (t.isClone && !t.decoy)) continue;
        const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
        if (d < 26 && d > 1 && (dx * fx + dz * fz) / d > 0.7 && Math.random() < dt * 6) GX.fx.sparks(V3(t.pos.x, t.pos.y + 1.2, t.pos.z), 3, 0xfff2a6, 1.2, 0.1, 1, 0.5);
      }
    }
    /* gigante: aparta a los que toca */
    if (c.bigT > 0) {
      for (const t of everyone) {
        if (t === c || !t.alive || t.state === 'blimp' || friendly(c, t) || (t.isClone && !t.decoy) || t.escT > 0) continue;
        const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
        if (d < 2 && Math.abs(t.pos.y - c.pos.y) < 3) knock(t, V3(dx / (d || 1), 0, dz / (d || 1)), 10, 4);
      }
    }
  }
}


/* ================= OBJETOS NUEVOS (dibujados por Bruno) =================
   Los que "sacan luz" no lastiman: al que le pegan se le escapan chispas de luz.
   En los modos sin luz, el golpe empuja y marea un ratito. */
const LUZ_MODE = () => mode === 'br' || !!(V && V.luz);
const enemyOK = (c, t) => !!t && t !== c && t.alive && t.state !== 'blimp' && !friendly(c, t) && !(t.isClone && !t.decoy) && !(t.team !== undefined && c.team !== undefined && t.team === c.team && !c.isClone);
function hitLuz(t, by, amt, dir, kind = 'golpe') {
  if (!enemyOK(by, t)) return false;
  if (t.decoy) { popDecoy(t, by); return true; }
  const p = V3(t.pos.x, t.pos.y + 1.2, t.pos.z);
  if (t.escT > 0) { GX.fx.ring(p, 1.6, 0x9fe8ff, 0.4); if (by.isPlayer) banner('Tenía burbuja: no le hizo nada', 1); return false; }
  if (dir) knock(t, V3(dir.x, 0, dir.z).normalize(), 5 + amt * 0.35, amt >= 20 ? 5 : 2.5);
  GX.fx.sparks(p, 8 + amt / 2, 0xffe28a, 4 + amt * 0.08, 0.1, 1, 0.55);
  const own = by.isClone && by.owner ? by.owner : by;
  if (LUZ_MODE()) {
    t.luz = Math.max(0, (t.luz ?? MAX_LUZ) - amt);
    if (own.isPlayer) { dmgNumber(V3(t.pos.x, t.pos.y + 2.3, t.pos.z), `-${amt} luz`, 'h'); stats.tags++; ecoGain(amt / 3); }
    if (t.isPlayer) hurtFlash = Math.min(1, hurtFlash + 0.25 + amt / 80);
    if (t.luz <= 0) knockOut(t, own, kind);
  } else {
    const st = clamp(amt * 0.05, 0.5, 2);
    t.frozenT = Math.max(t.frozenT, st); t.dizzyT = Math.max(t.dizzyT || 0, st);
    if (mode === 'estrellas' && stars) shakeStars(t, own);
    if (own.isPlayer) { dmgNumber(V3(t.pos.x, t.pos.y + 2.3, t.pos.z), '¡Mareado!', 'h'); stats.tags++; ecoGain(amt / 5); }
    if (t.isPlayer) hurtFlash = Math.min(1, hurtFlash + 0.2);
  }
  if (t.ai) t.ai.flee = { from: own, until: time + 3 };
  return true;
}
/* sonido con lado (izquierda o derecha según dónde está) */
function sPanNoise(p, vol, dur, freq, type = 'lowpass', q = 0.8) {
  if (!AC || !player || vol < 0.003) return;
  const dx = p.x - player.pos.x, dz = p.z - player.pos.z, d = Math.hypot(dx, dz);
  const pan = d > 0.5 ? clamp((dx * -Math.cos(yaw) + dz * Math.sin(yaw)) / d, -1, 1) : 0;
  const t = AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), P = AC.createStereoPanner ? AC.createStereoPanner() : null;
  s.buffer = noiseBuf; s.playbackRate.value = rand(0.85, 1.15); f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  s.connect(f); f.connect(g); if (P) { P.pan.value = pan; g.connect(P); P.connect(master); } else g.connect(master);
  s.start(t, rand(0, 3)); s.stop(t + dur + 0.03);
}
/* ---------- pasos: se escuchan (con lado) y aparecen marcados en el borde de la pantalla ---------- */
const STEP_R = 34;
function stepSounds(dt) {
  if (!player) return;
  const list = [];
  for (const c of everyone) {
    if (!c.alive || c.state !== 'ground' || !c.onGround || c.swimming || (c.isClone && !c.decoy) || c.fly) continue;
    const sp = Math.hypot(c.vel.x, c.vel.z); if (sp < 1.3) { c.stepAcc = 0; continue; }
    const d = c === player ? 0 : Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z); if (d > STEP_R) continue;
    c.stepAcc = (c.stepAcc || 0) + sp * dt;
    const stride = sp > 8 ? 2.2 : 1.55;
    if (c.stepAcc >= stride) { c.stepAcc -= stride; c.heardT = time; if (!!c.alt === !!player.alt) list.push([d, c, sp]); }
  }
  list.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < Math.min(7, list.length); i++) {
    const [d, c, sp] = list[i], run = sp > 8, w = splatAt(c.pos.x, c.pos.z), onRoad = WORLD_KIND === 'ciudad' || c.pos.y > terrainH(c.pos.x, c.pos.z) + 0.4;
    const v = Math.pow(1 - d / STEP_R, 1.5) * (run ? 0.2 : 0.11) * (c === player ? 0.3 : 1);
    sPanNoise(c.pos, v, run ? 0.12 : 0.1, onRoad ? 1500 : w[2] > 0.4 ? 900 : 520, 'bandpass', 1.1);
    if (d < 14) sPanNoise(c.pos, v * 0.6, 0.08, 180, 'lowpass', 0.7);
  }
}
const pasosEl = $('pasos'), pasoPool = [];
function updateStepHUD() {
  if (!pasosEl || !player) return;
  const out = [];
  if (player.alive) for (const c of everyone) {
    if (c === player || !c.alive || !c.heardT || time - c.heardT > 0.9 || (c.isClone && !c.decoy) || !!c.alt !== !!player.alt) continue;
    const d = Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z); if (d > 30) continue;
    const v = tmpA.set(c.pos.x, c.pos.y + 1, c.pos.z).project(camera);
    const onScreen = v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.92;
    if (onScreen && los(player, c)) continue;
    const dx = c.pos.x - camPos.x, dz = c.pos.z - camPos.z;
    const a = Math.atan2(dx * -Math.cos(yaw) + dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw));
    out.push({ a, k: (1 - d / 30) * (1 - (time - c.heardT) / 0.9), d });
  }
  out.sort((p, q) => q.k - p.k);
  for (let i = 0; i < 6; i++) {
    let el = pasoPool[i];
    if (!el) { el = document.createElement('div'); el.className = 'paso'; el.innerHTML = '<svg viewBox="0 0 40 40"><g fill="currentColor"><ellipse cx="13" cy="24" rx="5.5" ry="8.5"/><ellipse cx="13" cy="10" rx="4" ry="3.4"/><ellipse cx="27" cy="18" rx="5.5" ry="8.5"/><ellipse cx="27" cy="4.5" rx="4" ry="3.4"/></g></svg><b></b>'; pasosEl.appendChild(el); pasoPool.push(el); }
    const o = out[i];
    if (!o) { el.style.display = 'none'; continue; }
    const rx = innerWidth * 0.4, ry = innerHeight * 0.38, x = innerWidth / 2 + Math.sin(o.a) * rx, y = innerHeight / 2 - Math.cos(o.a) * ry;
    el.style.display = 'block'; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${o.a}rad)`; el.style.opacity = String(clamp(0.25 + o.k * 1.2, 0, 1));
    el.lastChild.textContent = o.d < 10 ? 'muy cerca' : '';
  }
}

/* ---------- proyectiles: rayitos oscuros, fuego, cartas, red y lanza ---------- */
const shots = [];
function shotFrom(c, dev) { return (dev && GX.deviceTip(c.h, dev)) || V3(c.pos.x + Math.sin(c.yaw) * 0.6 - Math.cos(c.yaw) * 0.25, c.pos.y + 1.4, c.pos.z + Math.cos(c.yaw) * 0.6 + Math.sin(c.yaw) * 0.25); }
function shotDir(c, from, speed) {
  if (c.isPlayer) {
    const a = aimRay(), T = assistAim(a, 70, 2.2, (t) => enemyOK(c, t));
    let aimP;
    if (T) aimP = V3(T.pos.x, T.pos.y + 1.1, T.pos.z);
    else { const h = castRay(a.o, a.d, 90, c, false); aimP = h && h.point ? h.point : a.o.clone().addScaledVector(a.d, 90); }
    return aimP.sub(from).normalize();
  }
  const T = c._gT && c._gT.alive ? c._gT : c.ai && c.ai.chase && c.ai.chase.alive ? c.ai.chase : null;
  if (T) {
    const dd = Math.hypot(T.pos.x - from.x, T.pos.z - from.z), lead = dd / Math.max(10, speed);
    const d = V3(T.pos.x + T.vel.x * lead, T.pos.y + 1.0 + dd * 0.004, T.pos.z + T.vel.z * lead).sub(from).normalize();
    d.x += rand(-0.035, 0.035); d.y += rand(-0.02, 0.03); d.z += rand(-0.035, 0.035); return d.normalize();
  }
  return botAim(c).d;
}
function fireShot(c, kind, o) {
  const from = shotFrom(c, o.dev), d = o.dir || shotDir(c, from, o.speed);
  const S = { kind, owner: c, p: from.clone(), v: d.multiplyScalar(o.speed), g: o.g || 0, life: o.life || 1.5, r: o.r || 0.4, mesh: o.mesh || null, spin: o.spin || 0, t: 0 };
  if (S.mesh) { S.mesh.position.copy(from); world.add(S.mesh); }
  shots.push(S); return S;
}
function clearShots() { for (const S of shots) if (S.mesh && S.mesh.parent) S.mesh.parent.remove(S.mesh); shots.length = 0; }
function shotImpact(S, at, t, solid) {
  const c = S.owner, dir = S.v.clone().setY(0);
  if (S.kind === 'oscuro') {
    GX.fx.sparks(at, 16, 0x7a2aff, 4, 0.12, 0, 0.45); GX.fx.sparks(at, 8, 0x1a0030, 3, 0.16, 0, 0.5);
    if (t) { hitLuz(t, c, 10, dir, 'oscurecedor'); if (t.isPlayer) t.darkT = 0.6; }
    else if (solid && solid.piece) hitSolid(solid, 40);
    sPanNoise(at, 0.05 * volAt(at) + 0.01, 0.12, 700);
  } else if (S.kind === 'fuego') {
    GX.fx.boom(at, 3.2, 0xff6a20, 'small'); GX.fx.sparks(at, 40, 0xffa040, 9, 0.16, 5, 0.7);
    if (t) hitLuz(t, c, 40, dir, 'fuego');
    for (const o of everyone) { if (o === t || !enemyOK(c, o)) continue; const dd = Math.hypot(o.pos.x - at.x, o.pos.z - at.z); if (dd < 3 && Math.abs(o.pos.y + 1 - at.y) < 2.5) hitLuz(o, c, 15, V3(o.pos.x - at.x, 0, o.pos.z - at.z), 'fuego'); }
    if (solid && solid.piece) hitSolid(solid, 160);
    sfxBoom(at, 'small'); if (player && Math.hypot(player.pos.x - at.x, player.pos.z - at.z) < 25) camShake = Math.max(camShake, 0.3);
  } else if (S.kind === 'carta') {
    GX.fx.sparks(at, 6, 0xfff6e0, 2.5, 0.07, 3, 0.3);
    if (t) { hitLuz(t, c, 5, dir, 'cartas'); sPanNoise(at, 0.06, 0.05, 3000, 'highpass'); }
    else if (solid && solid.piece) hitSolid(solid, 10);
  } else if (S.kind === 'red') {
    if (t) netTrap(t, c, 3); else GX.fx.puff(at, 0xb8a890, 1, 0.5, 0.2, 0.4);
  } else if (S.kind === 'lanza') {
    if (t) hitLuz(t, c, 25, dir, 'lanza');
    openVortex(at, c);
  }
}
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const S = shots[i]; S.life -= dt; S.t += dt;
    const p0 = S.p.clone(); S.v.y -= S.g * dt; S.p.addScaledVector(S.v, dt);
    const seg = S.p.clone().sub(p0), L = seg.length();
    let done = false;
    if (L > 1e-4) {
      const d = seg.clone().divideScalar(L);
      let ht = L + 1, hc = null;
      for (const t of everyone) {
        if (!enemyOK(S.owner, t)) continue;
        const cx = t.pos.x, cy = t.pos.y + 1.0, cz = t.pos.z;
        const k = clamp((cx - p0.x) * d.x + (cy - p0.y) * d.y + (cz - p0.z) * d.z, 0, L);
        const qx = p0.x + d.x * k - cx, qy = p0.y + d.y * k - cy, qz = p0.z + d.z * k - cz;
        if (Math.hypot(qx, qz) < S.r + 0.4 && Math.abs(qy) < 1.0 + S.r * 0.5 && k < ht) { ht = k; hc = t; }
      }
      const h = castRay(p0, d, Math.min(L, ht), S.owner, false);
      if (h && h.point && h.t <= Math.min(L, ht)) { shotImpact(S, h.point, null, h.solid || null); done = true; }
      else if (hc) { shotImpact(S, p0.clone().addScaledVector(d, ht), hc, null); done = true; }
      else if (S.mesh) {
        S.mesh.position.copy(S.p);
        if (S.kind === 'carta') { S.mesh.rotation.y += dt * 2; S.mesh.rotation.z += dt * S.spin; }
        else if (S.kind === 'red') { S.mesh.rotation.y += dt * 4; S.mesh.scale.setScalar(Math.min(1, 0.3 + S.t * 2.2)); }
        else if (S.kind !== 'fuego') S.mesh.quaternion.setFromUnitVectors(V3(0, 0, 1), d);
        else S.mesh.rotation.set(time * 7, time * 5, 0);
      }
      if (!done) {
        if (S.kind === 'fuego' && Math.random() < 0.9) GX.fx.sparks(S.p, 3, Math.random() < 0.5 ? 0xff8a20 : 0xffd040, 1.5, 0.14, -1, 0.35);
        else if (S.kind === 'oscuro' && Math.random() < 0.7) GX.fx.sparks(S.p, 2, 0x8a3aff, 0.6, 0.08, 0, 0.25);
        else if (S.kind === 'lanza' && Math.random() < 0.8) GX.fx.sparks(S.p, 2, Math.random() < 0.5 ? 0xffc23a : 0x6a7aff, 1, 0.1, 0, 0.4);
      }
    }
    if (!done && S.life <= 0) { if (S.kind === 'lanza') openVortex(S.p.clone(), S.owner); done = true; }
    if (done) { if (S.mesh && S.mesh.parent) S.mesh.parent.remove(S.mesh); shots.splice(i, 1); }
  }
}
const DARK_GEO = new THREE.CapsuleGeometry(0.05, 0.9, 4, 8), DARK_GLOW = new THREE.CapsuleGeometry(0.11, 1.0, 4, 10);
DARK_GEO.rotateX(Math.PI / 2); DARK_GLOW.rotateX(Math.PI / 2);
const DARK_M = new THREE.MeshBasicMaterial({ color: 0x0a0010 }), DARK_GM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.3, 2.2), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
function darkRay(c) {
  const g = new THREE.Group(); g.add(new THREE.Mesh(DARK_GEO, DARK_M), new THREE.Mesh(DARK_GLOW, DARK_GM));
  fireShot(c, 'oscuro', { dev: 'oscurecedor', speed: 72, life: 0.9, r: 0.35, mesh: g });
  const v = volAt(c.pos); if (v > 0.03) { sTone(300, 0.18, 0.06 * v, 'sawtooth', 90); sTone(1200, 0.1, 0.03 * v, 'sine', 400); }
  return true;
}
function fireBall(c) {
  const m = GX.makeFireball(); m.scale.setScalar(0.55);
  const g = new THREE.Group(); g.add(m, glowSprite(0xff7a20, 3.2, 0.9));
  fireShot(c, 'fuego', { dev: 'bolafuego', speed: 46, life: 1.6, r: 0.55, mesh: g });
  const v = volAt(c.pos); if (v > 0.03) { sNoise(0.3 * v, 0.5, 1400); sTone(160, 0.45, 0.1 * v, 'sawtooth', 60); }
  if (c.isPlayer) camShake = Math.max(camShake, 0.25);
  return true;
}
let cardN = 0;
function throwCard(c) {
  const m = GX.makeCard(cardN++ * 7 + randi(0, 39)); m.scale.setScalar(1.5);
  fireShot(c, 'carta', { speed: 38, g: 3, life: 1.1, r: 0.28, mesh: m, spin: rand(18, 26) });
  const v = volAt(c.pos); if (v > 0.03) sNoise(0.08 * v, 0.06, 4200);
  return true;
}
function throwNet(c) {
  const m = GX.makeNetFly(); m.scale.setScalar(0.3);
  fireShot(c, 'red', { speed: 26, g: 8, life: 1.4, r: 0.9, mesh: m });
  const v = volAt(c.pos); if (v > 0.03) sNoise(0.15 * v, 0.25, 900);
  return true;
}
function throwSpear(c) {
  const m = GX.makeDevice('lanza'); m.scale.setScalar(1.4);
  fireShot(c, 'lanza', { dev: 'lanza', speed: 44, g: 9, life: 1.8, r: 0.45, mesh: m });
  const v = volAt(c.pos); if (v > 0.03) { sNoise(0.2 * v, 0.4, 2200); sTone(500, 0.4, 0.05 * v, 'sine', 1400); }
  return true;
}
/* ---------- Lanza del Tejido Cósmico: el remolino chupa a los de alrededor y después viajás hasta ahí ---------- */
function openVortex(at, owner) {
  const gy = groundAt(at.x, at.z, at.y + 1), y = Math.max(at.y, gy + 1.3);
  const g = GX.makeVortex(); g.position.set(at.x, y, at.z); g.scale.setScalar(0.1);
  addProp({ type: 'vortex', x: at.x, y, z: at.z, gy, life: 3.2, t: 0, mesh: g, owner, hit: new Set() });
  GX.fx.ring(V3(at.x, gy + 0.2, at.z), 6, 0xb08aff, 0.6, true);
  const v = volAt(at); if (v > 0.03) { sTone(70, 3, 0.16 * v, 'sine', 40); sNoise(0.2 * v, 3, 300); }
  if (owner.isPlayer) banner('¡Rasgaste el tejido del universo!', 1.6, 'rqb', 'En 3 s viajás hasta la lanza');
}
function stepVortex(P, dt) {
  P.t += dt;
  const k = Math.min(1, P.t / 0.5) * (P.life < 0.5 ? P.life / 0.5 : 1), U = P.mesh.userData;
  P.mesh.scale.setScalar(Math.max(0.05, k));
  U.disc.rotation.z += dt * 4; U.r1.rotation.z += dt * 2.2; U.r2.rotation.z -= dt * 1.6; U.halo.rotation.x += dt * 3;
  if (Math.random() < dt * 30) { const a = rand(0, 6.28), r = rand(2, 6); GX.fx.sparks(V3(P.x + Math.cos(a) * r, P.y + rand(-1, 1), P.z + Math.sin(a) * r), 1, Math.random() < 0.5 ? 0xffc23a : 0x9a7aff, 0.4, 0.1, 0, 0.5); }
  for (const t of everyone) {
    if (!enemyOK(P.owner, t)) continue;
    const dx = P.x - t.pos.x, dz = P.z - t.pos.z, d = Math.hypot(dx, dz);
    if (d > 13 || Math.abs(t.pos.y - P.y) > 8) continue;
    const pull = 32 * (1 - d / 13) * dt;
    t.kb.x += (dx / (d || 1)) * pull; t.kb.z += (dz / (d || 1)) * pull;
    if (d < 2.6 && !P.hit.has(t)) { P.hit.add(t); hitLuz(t, P.owner, 25, V3(-dx, 0, -dz), 'lanza'); }
  }
  if (P.life <= dt) {
    const o = P.owner;
    if (o.alive && !o.alt) {
      GX.fx.sparks(V3(o.pos.x, o.pos.y + 1, o.pos.z), 30, 0x9a7aff, 4, 0.1, 0, 0.6);
      o.pos.set(P.x, groundAt(P.x, P.z, P.y + 1) + 0.05, P.z); o.vel.set(0, 0, 0); o.kb.set(0, 0, 0); o.nav = null; o.onGround = false; o.state = 'ground';
      GX.fx.sparks(V3(P.x, P.y, P.z), 60, 0xffc23a, 7, 0.14, 0, 0.9); GX.fx.ring(V3(P.x, P.gy + 0.2, P.z), 5, 0xffc23a, 0.6, true);
      if (o.isPlayer) banner('¡Viajaste por el tejido cósmico!', 1.4);
    }
  }
}
/* ---------- Red: el primero que agarra queda atrapado 3 s ---------- */
function netTrap(t, by, dur) {
  if (t.decoy) { popDecoy(t, by); return; }
  if (t.escT > 0) { GX.fx.ring(V3(t.pos.x, t.pos.y + 1, t.pos.z), 1.6, 0x9fe8ff, 0.4); return; }
  t.netT = dur; t.frozenT = Math.max(t.frozenT, dur); t.fly = null; t.grap = null; t.vel.x = t.vel.z = 0; t.emote = null;
  if (t.state === 'glide') { t.state = 'ground'; t.h.glider.visible = false; }
  const m = GX.makeNetCage(); m.position.copy(t.pos); world.add(m);
  addProp({ type: 'netcage', x: t.pos.x, y: t.pos.y, z: t.pos.z, life: dur, mesh: m, t });
  GX.fx.puff(V3(t.pos.x, t.pos.y + 1, t.pos.z), 0xd8d0c0, 2, 0.6, 0.2, 0.4);
  const v = volAt(t.pos); if (v > 0.03) { sNoise(0.18 * v, 0.3, 800); sTone(300, 0.2, 0.05 * v, 'triangle', 150); }
  if (t.isPlayer) banner('¡Te atraparon con una red!', 1.6, 'rsb', '3 segundos sin moverte');
  else if (by.isPlayer) banner(`¡Atrapaste a ${dispName(t)}!`, 1.2);
}
/* ---------- Tridente: impulso hacia adelante ---------- */
function tridentDash(c) {
  const f = c.isPlayer ? { x: Math.sin(yaw), z: Math.cos(yaw) } : fwd(c);
  c.kb.x += f.x * 42; c.kb.z += f.z * 42; c.vel.y = Math.max(c.vel.y, c.onGround ? 6.5 : 3); c.onGround = false; c.dashT = 0.5; c.fly = c.fly && c.fly.kind === 'ventilador' ? c.fly : null;
  GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 3, 0x34e0d0, 0.4, true);
  for (let i = 0; i < 3; i++) GX.fx.puff(V3(c.pos.x - f.x * i, c.pos.y + 1, c.pos.z - f.z * i), 0xc8f6ff, 1.2, 0.4, 0.2, 0.4);
  const v = volAt(c.pos); if (v > 0.03) { sNoise(0.22 * v, 0.35, 2600); sTone(400, 0.25, 0.06 * v, 'sine', 1200); }
  if (c.isPlayer) camShake = Math.max(camShake, 0.2);
  return true;
}
/* ---------- Botón de Apagado: el que apuntás queda apagado (quieto y gris) 5 s ---------- */
function rayTarget(c, range, cone) {
  const { o, d } = c.isPlayer ? aimRay() : botAim(c);
  if (!c.isPlayer && c._gT && c._gT.alive && enemyOK(c, c._gT)) return c._gT;
  let best = null, bs = 1e9;
  for (const t of everyone) {
    if (!enemyOK(c, t)) continue;
    const vx = t.pos.x - o.x, vy = t.pos.y + 1.1 - o.y, vz = t.pos.z - o.z, L = Math.hypot(vx, vy, vz); if (L > range || L < 0.5) continue;
    const ang = Math.acos(clamp((vx * d.x + vy * d.y + vz * d.z) / L, -1, 1)); if (ang > cone) continue;
    const s = ang * L + L * 0.02; if (s < bs && los(c, t)) { bs = s; best = t; }
  }
  return best;
}
function powerOff(t, by, dur) {
  if (t.decoy) { popDecoy(t, by); return; }
  if (t.escT > 0) { GX.fx.ring(V3(t.pos.x, t.pos.y + 1, t.pos.z), 1.6, 0x9fe8ff, 0.4); if (by.isPlayer) banner('Tenía burbuja', 1); return; }
  t.frozenT = Math.max(t.frozenT, dur); t.offT = dur; t.fly = null; t.grap = null; t.vel.x = t.vel.z = 0; t.emote = null; t.moon && endMoon(t);
  if (t.state === 'glide') { t.state = 'ground'; t.h.glider.visible = false; }
  GX.setOff(t.h, true);
  GX.fx.sparks(V3(t.pos.x, t.pos.y + 1.2, t.pos.z), 30, 0xff3030, 4, 0.1, -2, 0.6);
  const v = volAt(t.pos); if (v > 0.03) { sTone(880, 0.6, 0.08 * v, 'square', 60); sNoise(0.08 * v, 0.2, 3000); }
  if (t.isPlayer) banner('¡Te apagaron!', 1.6, 'rsb', `${dispName(by)} apretó el Botón de Apagado · 5 s`);
  else if (by.isPlayer) banner(`¡Apagaste a ${dispName(t)}!`, 1.3);
  if (by.isPlayer || t.isPlayer) feed(`${esc(dispName(by))} apagó por 5 s a ${esc(dispName(t))}`, true, true);
}
function powerButton(c) {
  const t = rayTarget(c, 40, 0.17), from = shotFrom(c, 'apagado');
  const { o, d } = c.isPlayer ? aimRay() : botAim(c);
  if (!t) { GX.fx.beam(from, o.clone().addScaledVector(d, 30), 0xff3030, 0.03, 0.2); return true; }
  GX.fx.beam(from, V3(t.pos.x, t.pos.y + 1.1, t.pos.z), 0xff2a2a, 0.05, 0.35);
  powerOff(t, c, 5);
  return true;
}
/* ---------- Súper Puño y Doble Filo Mágico ---------- */
function punch(c) {
  c.swingT = c.swingDur = 0.3; c.useCd = 0.45;
  const f = c.isPlayer ? { x: Math.sin(yaw), z: Math.cos(yaw) } : fwd(c);
  let best = null, bd = 3.4;
  for (const t of everyone) {
    if (!enemyOK(c, t)) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(t.pos.y - c.pos.y) > 2.2) continue;
    if (d > 1 && (dx * f.x + dz * f.z) / d < 0.3) continue;
    bd = d; best = t;
  }
  const v = volAt(c.pos); if (v > 0.03) sNoise(0.1 * v, 0.12, 1800);
  if (!best) return false;
  const dir = V3(best.pos.x - c.pos.x, 0, best.pos.z - c.pos.z).normalize();
  hitLuz(best, c, 20, dir, 'puño');
  const p = V3(best.pos.x, best.pos.y + 1.2, best.pos.z);
  GX.fx.ring(p, 1.4, 0x8fe3ff, 0.3); GX.fx.sparks(p, 24, 0xffffff, 7, 0.1, 2, 0.4);
  if (v > 0.03) { sTone(120, 0.18, 0.2 * v, 'sine', 50); sNoise(0.25 * v, 0.1, 900); }
  if (c.isPlayer || best.isPlayer) camShake = Math.max(camShake, 0.35);
  return true;
}
function spinAxe(c) {
  c.spinT = 0.5; c.swingT = c.swingDur = 0.5;
  let n = 0;
  for (const t of everyone) {
    if (!enemyOK(c, t)) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d < 4.2 && Math.abs(t.pos.y - c.pos.y) < 2.5) { hitLuz(t, c, 15, V3(dx, 0, dz), 'hacha'); knock(t, V3(dx / (d || 1), 0, dz / (d || 1)), 10, 3); n++; }
  }
  for (let i = 0; i < 3; i++) GX.fx.ring(V3(c.pos.x, c.pos.y + 0.6 + i * 0.4, c.pos.z), 4.2, i === 1 ? 0xffffff : 0x8fe3ff, 0.35 + i * 0.08, true);
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; GX.fx.sparks(V3(c.pos.x + Math.cos(a) * 3.6, c.pos.y + 1.1, c.pos.z + Math.sin(a) * 3.6), 2, 0x8fe3ff, 2, 0.1, 0, 0.4); }
  const v = volAt(c.pos); if (v > 0.03) { sNoise(0.22 * v, 0.45, 2400); sTone(600, 0.4, 0.05 * v, 'triangle', 1500); }
  if (c.isPlayer && n) banner(`¡Giro mágico! Le diste a ${n}`, 1.1);
  return true;
}
/* ---------- Bombilla de Luz: un flash que deja ciegos 3 s a los que están cerca ---------- */
function bulbFlash(c) {
  const p = V3(c.pos.x, c.pos.y + 2, c.pos.z);
  GX.fx.boom(p, 4, 0xfff6d8, 'wave'); GX.fx.sparks(p, 60, 0xfff6c0, 10, 0.2, 0, 0.6); GX.fx.muzzle(p, 4);
  let n = 0;
  for (const t of everyone) {
    if (!enemyOK(c, t)) continue;
    const d = Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z);
    if (d > 16 || Math.abs(t.pos.y - c.pos.y) > 7 || !los(c, t)) continue;
    t.blindT = 3; n++;
    if (t.ai) { t.ai.chase = null; t.ai.goal = null; }
    if (t.isPlayer) banner('¡Te encandilaron!', 1.6, 'rsb', '3 segundos sin ver');
  }
  const v = volAt(c.pos); if (v > 0.03) { sTone(2400, 0.3, 0.08 * v, 'sine', 4000); sNoise(0.12 * v, 0.2, 6000); }
  if (c.isPlayer) banner(n ? `¡Encandilaste a ${n}!` : '¡Flash!', 1.2);
  return true;
}
/* ---------- Ventilador: volás como helicóptero 7,5 s (si assets/sonidos/sonidos.json nombra un audio, suena ese) ---------- */
let heliBuf = null, heliTried = false;
function loadHeliSound() {
  if (heliTried || !AC) return; heliTried = true;
  fetch('assets/sonidos/sonidos.json').then((r) => (r.ok ? r.json() : {})).then((j) => (j && j.helicoptero ? fetch('assets/sonidos/' + j.helicoptero) : null)).then((r) => (r && r.ok ? r.arrayBuffer() : null)).then((b) => (b ? AC.decodeAudioData(b) : null)).then((buf) => { heliBuf = buf; }).catch(() => {});
}
function sfxHeli(c, dur) {
  if (!AC) return; loadHeliSound();
  const v = volAt(c.pos); if (v < 0.04) return;
  const t = AC.currentTime, g = AC.createGain(); g.connect(master);
  if (heliBuf) { const s = AC.createBufferSource(); s.buffer = heliBuf; s.loop = true; g.gain.setValueAtTime(0.55 * v, t); g.gain.setValueAtTime(0.55 * v, t + dur - 0.4); g.gain.linearRampToValueAtTime(0.0001, t + dur); s.connect(g); s.start(t); s.stop(t + dur + 0.05); return; }
  /* sin archivo: el "chop chop" de las aspas con ruido filtrado y un golpe grave */
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), am = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain(), o = AC.createOscillator(), og = AC.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 700;
  am.gain.value = 0.5; lfo.type = 'square'; lfo.frequency.setValueAtTime(10, t); lfo.frequency.linearRampToValueAtTime(15, t + 1); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
  o.type = 'sine'; o.frequency.value = 58; og.gain.value = 0.6; o.connect(og); og.connect(am);
  s.connect(f); f.connect(am); am.connect(g);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32 * v, t + 0.4); g.gain.setValueAtTime(0.32 * v, t + dur - 0.5); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  s.start(t); lfo.start(t); o.start(t); s.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05); o.stop(t + dur + 0.05);
}
function fanFly(c, dur) {
  c.fly = { kind: 'ventilador', t: dur, dur }; c.grap = null; c.state = 'ground'; c.h.glider.visible = false;
  c.vel.y = Math.max(c.vel.y, 8); c.onGround = false; c.glideAuto = true;
  sfxHeli(c, dur);
  if (c.isPlayer) banner('¡Ventilador!', 1.4, '', '7,5 s de vuelo · Espacio para subir');
  return true;
}
/* ---------- Pincel: 10 s para dibujar paredes con el clic apretado (se pueden romper) ---------- */
const PAINT_COLS = [0xff3b3b, 0xff9a1f, 0xffe23a, 0x3dff6e, 0x34c6ff, 0x7a5cff, 0xff4fd8];
function paintWall(c, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 0.4) return;
  const n = Math.max(1, Math.ceil(L / 1.1));
  for (let i = 0; i < n && (c.paintN || 0) < 46; i++) {
    const u0 = i / n, u1 = (i + 1) / n, x0 = a.x + dx * u0, z0 = a.z + dz * u0, x1 = a.x + dx * u1, z1 = a.z + dz * u1;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, y = groundAt(cx, cz, Math.max(a.y, b.y) + 1.2), len = L / n + 0.12, H = 2.6;
    const m = new THREE.Mesh(PBOX, GX.paintMat(c.paintCol)); m.scale.set(0.42, H, len); m.position.set(cx, y + H / 2 - 0.05, cz); m.rotation.y = Math.atan2(dx, dz); m.castShadow = m.receiveShadow = true;
    world.add(m); m.updateMatrixWorld(true);
    const hw = Math.abs(Math.sin(m.rotation.y)) * len / 2 + 0.22, hd = Math.abs(Math.cos(m.rotation.y)) * len / 2 + 0.22;
    const s = addSolid({ kind: 'box', minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd, minY: y - 0.1, maxY: y + H, res: null, piece: true, paint: true, mi: 0, hp: 150, maxHp: 150, obj: m }, [m]);
    camAdd(m);
    c.paintN = (c.paintN || 0) + 1;
    GX.fx.sparks(V3(cx, y + H * 0.8, cz), 4, c.paintCol, 2, 0.1, 4, 0.5);
    addProp({ type: 'paintwall', x: cx, y, z: cz, life: 90, mesh: null, solid: s, keepMesh: m });
  }
  const v = volAt(b); if (v > 0.03) sNoise(0.06 * v, 0.12, 1200);
}
function paintStep(c, dt) {
  c.paintT = Math.max(0, c.paintT - dt);
  if (!c.isPlayer) return;
  if (!mouseDown || c.paintT <= 0) { c.paintLast = null; return; }
  const { o, d } = aimRay(), h = castRay(o, d, 30, c, false);
  if (!h || !h.point) return;
  const q = V3(h.point.x, groundAt(h.point.x, h.point.z, h.point.y + 0.5), h.point.z);
  if (!c.paintLast) { c.paintLast = q; return; }
  if (q.distanceTo(c.paintLast) > 1.2) { paintWall(c, c.paintLast, q); c.paintLast = q; }
}
function botPaint(b, from) {
  b.paintCol = pick(PAINT_COLS); b.paintN = 0;
  const dx = from.pos.x - b.pos.x, dz = from.pos.z - b.pos.z, d = Math.hypot(dx, dz) || 1, mx = b.pos.x + dx / d * 3, mz = b.pos.z + dz / d * 3;
  const px = -dz / d * 3.5, pz = dx / d * 3.5;
  paintWall(b, V3(mx - px, b.pos.y, mz - pz), V3(mx + px, b.pos.y, mz + pz));
  return true;
}
/* ---------- Alterarealidades: un rayo violeta manda al otro a un universo paralelo 1 minuto ---------- */
let altAudio = null;
function altSound(on) {
  if (!AC) return;
  if (on && !altAudio) {
    const g = AC.createGain(); g.gain.value = 0; g.connect(master);
    const os = [55, 58.3, 82.4].map((f, i) => { const o = AC.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; o.connect(lp); lp.connect(g); o.start(); return o; });
    g.gain.setTargetAtTime(0.11, AC.currentTime, 0.8);
    altAudio = { g, os, whisper: 2 };
  } else if (!on && altAudio) {
    const A = altAudio; altAudio = null; A.g.gain.setTargetAtTime(0, AC.currentTime, 0.3); setTimeout(() => A.os.forEach((o) => { try { o.stop(); } catch (e) { /* ya paró */ } }), 1500);
  }
}
function sendAlt(t, by) {
  if (t.decoy) { popDecoy(t, by); return; }
  if (t.escT > 0) { GX.fx.ring(V3(t.pos.x, t.pos.y + 1, t.pos.z), 1.6, 0x9fe8ff, 0.4); if (by.isPlayer) banner('Tenía burbuja', 1); return; }
  const p = V3(t.pos.x, t.pos.y + 1.1, t.pos.z);
  GX.fx.sparks(p, 70, 0xb05cff, 6, 0.14, 0, 1); GX.fx.ring(V3(t.pos.x, t.pos.y + 0.2, t.pos.z), 3, 0xb05cff, 0.6, true); GX.fx.puff(p, 0x6a20c0, 2.5, 0.8, 0.4, 0.6);
  endDisguise(t); t.emote = null; t.fly = null; t.grap = null; t.alt = true; t.altT = 60; t.altWas = { luz: t.luz };
  if (t.carry && flag) { const F = flag.f.find((q) => q.carrier === t); if (F) dropFlag(F, by); }
  if (t.ai) { t.ai.chase = null; t.ai.goal = null; }
  for (const o of everyone) if (o.ai && o.ai.chase === t) o.ai.chase = null;
  const v = volAt(t.pos); if (v > 0.03) { sTone(400, 0.9, 0.08 * v, 'sawtooth', 60); sTone(1200, 0.7, 0.04 * v, 'sine', 200, 0.1); }
  if (t.isPlayer) { banner('¡Te mandaron a un universo paralelo!', 3, 'rqb', 'Todo es violeta: nadie te ve ni te puede tocar · volvés en 1 minuto'); altSound(true); }
  else if (by.isPlayer) banner(`¡Mandaste a ${dispName(t)} a otro universo!`, 1.6, 'rqb', 'Vuelve en 1 minuto');
  feed(`${esc(dispName(by))} mandó a ${esc(dispName(t))} a un universo paralelo`, by.isPlayer || t.isPlayer, true);
}
function altRay(c) {
  const t = rayTarget(c, 45, 0.16), from = shotFrom(c, 'alterarealidades');
  const { o, d } = c.isPlayer ? aimRay() : botAim(c);
  const end = t ? V3(t.pos.x, t.pos.y + 1.1, t.pos.z) : o.clone().addScaledVector(d, 35);
  GX.fx.beam(from, end, 0xb05cff, 0.14, 0.5); GX.fx.beam(from, end, 0x6a20c0, 0.3, 0.35);
  for (let i = 1; i < 10; i++) GX.fx.sparks(from.clone().lerp(end, i / 10), 2, 0xd8a8ff, 1.5, 0.08, 0, 0.4);
  const v = volAt(c.pos); if (v > 0.03) { sTone(900, 0.5, 0.07 * v, 'sine', 120); sNoise(0.12 * v, 0.4, 2500); }
  if (!t) { if (c.isPlayer) banner('El rayo no le dio a nadie', 1); return c.isPlayer ? false : true; }
  sendAlt(t, c);
  return true;
}
function updateAltWorld(dt) {
  for (const c of everyone) {
    if (!c.alt) continue;
    c.altT -= dt;
    if (c.isPlayer && altAudio && Math.random() < dt * 0.5) { const v = 0.05; sNoise(v, 0.6, rand(1500, 3500)); sTone(rand(180, 260), 0.8, 0.02, 'sine', rand(90, 140)); }
    if (c.altT <= 0 || !c.alive) {
      c.alt = false; c.altT = 0;
      if (c.alive) {
        if (LUZ_MODE()) c.luz = 10;
        const p = V3(c.pos.x, c.pos.y + 1.1, c.pos.z); GX.fx.sparks(p, 60, 0xb05cff, 6, 0.14, 0, 0.9); GX.fx.ring(V3(c.pos.x, c.pos.y + 0.2, c.pos.z), 3, 0xb05cff, 0.6, true);
        if (c.isPlayer) banner('¡Volviste al mundo real!', 2.4, 'rqb', LUZ_MODE() ? 'Con 10 de luz: juntá orbes rápido' : '');
      }
      if (c.isPlayer) altSound(false);
    }
  }
}
/* ---------- todo lo nuevo, cada cuadro ---------- */
function updateNewItems(dt) {
  updateShots(dt); updateAltWorld(dt);
  for (const P of gprops) {
    if (P.type === 'vortex' && P.life > 0) stepVortex(P, dt);
    else if (P.type === 'netcage') { if (P.t.alive) { P.mesh.position.set(P.t.pos.x, P.t.pos.y, P.t.pos.z); P.mesh.rotation.y = Math.sin(time * 9) * 0.06; } else P.life = 0; }
    else if (P.type === 'paintwall' && !P.solid.alive) P.life = 0;
  }
  for (const c of everyone) {
    if (c.paintT > 0) paintStep(c, dt);
    if (c.offT > 0) { c.offT -= dt; if (c.offT <= 0 || !c.alive) { c.offT = 0; GX.setOff(c.h, false); if (c.alive) { GX.fx.sparks(V3(c.pos.x, c.pos.y + 1.2, c.pos.z), 20, 0x30ff60, 3, 0.08, 1, 0.5); if (volAt(c.pos) > 0.03) sTone(200, 0.4, 0.06 * volAt(c.pos), 'square', 900); } } }
    if (c.blindT > 0) c.blindT = Math.max(0, c.blindT - dt);
    if (c.netT > 0) c.netT = Math.max(0, c.netT - dt);
    if (c.dashT > 0) { c.dashT -= dt; if (Math.random() < 0.7) GX.fx.sparks(V3(c.pos.x, c.pos.y + 0.9, c.pos.z), 2, 0x34e0d0, 1, 0.12, 0, 0.35); for (const t of everyone) { if (!enemyOK(c, t)) continue; const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz); if (d < 1.4 && Math.abs(t.pos.y - c.pos.y) < 2) knock(t, V3(dx / (d || 1), 0, dz / (d || 1)), 9, 4); } }
    if (c.spinT > 0) c.spinT = Math.max(0, c.spinT - dt);
    if (c.darkT > 0) c.darkT = Math.max(0, c.darkT - dt);
    if (c.dizzyT > 0) { c.dizzyT -= dt; if (Math.random() < dt * 8) GX.fx.sparks(V3(c.pos.x, c.pos.y + 2.1, c.pos.z), 1, 0xffe23a, 1, 0.08, -1, 0.4); }
  }
  /* efectos de pantalla del jugador */
  const p = player;
  if (p) {
    GX.setScreenFx('alt', p.alt ? Math.min(1, (60 - p.altT) * 1.2, p.altT * 0.8) : 0);
    GX.setScreenFx('blind', p.blindT > 0 ? Math.min(1, p.blindT / 1.2) * 0.97 : 0);
    GX.setScreenFx('off', p.offT > 0 ? 0.85 : 0);
    GX.setScreenFx('dark', p.darkT > 0 ? p.darkT / 0.6 * 0.7 : 0);
  }
}
function newItemUse(c, type, G0) {
  switch (type) {
    case 'tridente': return tridentDash(c);
    case 'alterarealidades': return altRay(c);
    case 'apagado': return powerButton(c);
    case 'oscurecedor': return darkRay(c);
    case 'ventilador': return fanFly(c, G0.dur);
    case 'superpuno': return punch(c);
    case 'bolafuego': return fireBall(c);
    case 'cartas': return throwCard(c);
    case 'bombilla': return bulbFlash(c);
    case 'lanza': return throwSpear(c);
    case 'red': return throwNet(c);
    case 'doblefilo': return spinAxe(c);
    case 'pincel':
      c.paintT = 10; c.paintLast = null; c.paintN = 0; c.paintCol = pick(PAINT_COLS);
      if (c.isPlayer) banner('¡Pincel mágico!', 2, '', 'Tenés 10 s: mantené el clic y dibujá paredes');
      else if (c._gT && c._gT.alive) botPaint(c, c._gT);
      return true;
  }
  return false;
}
/* los Ecos también usan lo nuevo, según lo que les pasa */
function botNewItems(b, has, use, near) {
  const atk = b.ai && b.ai.chase && b.ai.chase.alive && enemyOK(b, b.ai.chase) ? { o: b.ai.chase, d: dist2(b, b.ai.chase) } : near((o) => (o.ai ? o.ai.chase === b : o.isPlayer && dist2(o, b) < 14) || (mode === 'esc' && b.role !== o.role) || (o.team !== undefined && o.team !== b.team) || (LUZ_MODE() && b.luz > 40), 30);
  const thr = near((o) => (o.ai ? o.ai.chase === b : o.isPlayer) || (mode === 'esc' && b.role === 'hider' && o.role === 'seeker'), 14);
  const T = atk && atk.o;
  if (T && los(b, T)) {
    const d = atk.d;
    if (has('alterarealidades') && d < 40 && Math.random() < 0.5) return use('alterarealidades', { t: T, face: T });
    if (has('bolafuego') && d < 38) return use('bolafuego', { t: T, face: T });
    if (has('oscurecedor') && d < 34) return use('oscurecedor', { t: T, face: T });
    if (has('cartas') && d < 26) { b._cardBurst = 6; return use('cartas', { t: T, face: T }); }
    if (has('lanza') && d < 30 && d > 6) return use('lanza', { t: T, face: T });
    if (has('apagado') && d < 30) return use('apagado', { t: T, face: T });
    if (has('red') && d < 15) return use('red', { t: T, face: T });
    if (has('superpuno') && d < 3) return use('superpuno', { t: T, face: T });
    if (has('doblefilo') && d < 3.8) return use('doblefilo', { t: T });
  }
  if (thr) {
    if (has('bombilla') && thr.d < 12) return use('bombilla');
    if (has('pincel') && thr.d < 14) return use('pincel', { t: thr.o });
    if (has('tridente') && thr.d < 10) { b.yaw = Math.atan2(b.pos.x - thr.o.pos.x, b.pos.z - thr.o.pos.z); return use('tridente'); }
    if (has('ventilador') && thr.d < 8) return use('ventilador');
    if (has('doblefilo') && thr.d < 3.8) return use('doblefilo');
  }
  if (has('tridente') && b.ai && b.ai.goal && Math.hypot(b.ai.goal.x - b.pos.x, b.ai.goal.z - b.pos.z) > 35 && Math.random() < 0.15) { b.yaw = Math.atan2(b.ai.goal.x - b.pos.x, b.ai.goal.z - b.pos.z); return use('tridente'); }
  if (has('ventilador') && ((mode === 'lava' && lava && lava.on && b.pos.y - lavaY < 5) || (mode === 'carrera' && Math.random() < 0.1))) { if (b.ai) b.ai.flyUp = true; return use('ventilador'); }
  return false;
}


/* ================= MODOS NUEVOS ================= */
/* ---------- La Corona: quedate en el círculo dorado ---------- */
let corona = null, cong = null;
/* La Corona: tres círculos dorados a la vez; estar adentro de cualquiera suma un punto por segundo */
const CORONA_N = 3, CORONA_R = 21;
function coronaVisual() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(CORONA_R, CORONA_R, 1.4, 72, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 0.6), transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  ring.position.y = 0.7; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 160, 16, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.8, 0.5), transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  beam.position.y = 80; g.add(beam);
  // Diadema calada con ocho puntas y engaste continuo.
  const crown = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffbd37, metalness: 0.73, roughness: 0.26, emissive: 0xc56303, emissiveIntensity: 0.62, side: THREE.DoubleSide });
  const points = new THREE.CylinderGeometry(1.9, 1.54, 1.35, 32, 1, true);
  const p = points.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) {
    const k = i % 4 === 0 ? 1 : i % 2 === 0 ? 0 : 0.18;
    p.setXYZ(i, p.getX(i) * (0.88 + k * 0.12), -0.24 + k, p.getZ(i) * (0.88 + k * 0.12));
  }
  points.computeVertexNormals();
  crown.add(new THREE.Mesh(points, gold));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.105, 8, 48), gold);
  rim.rotation.x = Math.PI / 2; rim.position.y = -0.59; crown.add(rim);
  const gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14), new THREE.MeshStandardMaterial({ color: 0xd81235, emissive: 0x97111d, metalness: 0.32, roughness: 0.21 }), 8);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    gems.setMatrixAt(i, GX.mtx(1.75 * Math.sin(a), 0, 1.75 * Math.cos(a), 0, a, 1, 1, 1.52, 0.72));
  }
  crown.add(gems); crown.position.y = 9; g.add(crown);
  world.add(g);
  return { g, ring, crown };
}
function coronaMove(first) {
  const cands = POIS.filter((q) => !q.island && !q.mansion), olds = corona.zones.slice(), used = [];
  const far = (q) => used.every((u) => Math.hypot(u.x - q.x, u.z - q.z) > corona.R * 3 && u.n !== q.n);
  if (corona.fixedZ && !first) { corona.move = 1e9; return; }
  for (let i = 0; i < corona.n; i++) {
    const Z0 = olds[i];
    let pool = cands.filter(far);
    if (Z0) { const nb = pool.filter((q) => q.n !== Z0.name).sort((a, b) => Math.hypot(a.x - Z0.x, a.z - Z0.z) - Math.hypot(b.x - Z0.x, b.z - Z0.z)).slice(0, 4); if (nb.length) pool = nb; }
    if (!pool.length) pool = cands.filter((q) => !used.includes(q));
    const P = pick(pool.length ? pool : cands); used.push(P);
    const q = corona.fixedZ ? highestLand() : randomLand(P.x, P.z, Math.max(8, (P.r || 20) * 0.6));
    const Z = { x: q.x, z: q.z, y: terrainH(q.x, q.z), name: corona.fixedZ ? 'la Cima' : P.n };
    corona.zones[i] = Z;
    const V = corona.vis[i] || (corona.vis[i] = coronaVisual());
    V.g.position.set(Z.x, Z.y, Z.z);
    const sk = corona.R / CORONA_R; V.ring.scale.set(sk, 1, sk);
    // Mantener el borde visual sobre la pendiente sin tocar el radio de captura.
    const edge = V.ring.geometry.attributes.position;
    for (let k = 0; k < edge.count; k++) {
      const dh = terrainH(q.x + edge.getX(k) * sk, q.z + edge.getZ(k) * sk) - Z.y;
      edge.setY(k, dh + (k < edge.count / 2 ? 0.7 : -0.85));
    }
    edge.needsUpdate = true;
    V.ring.geometry.computeBoundingSphere();
  }
  corona.zone = corona.zones[0];
  corona.move = V.move || 60; corona.gen++;
  if (!first) { banner('¡Las coronas se movieron!', 2.2, '', corona.zones.map((Z) => Z.name).join(' · ')); feed(`Los círculos se movieron a <b>${corona.zones.map((Z) => esc(Z.name)).join('</b>, <b>')}</b>`, true, true); }
}
/* el punto más alto de la isla (Rey de la Colina) */
function highestLand() {
  let best = { x: 0, z: 0 }, bh = -1e9;
  for (let x = -ISLAND_R; x <= ISLAND_R; x += 10) for (let z = -ISLAND_R; z <= ISLAND_R; z += 10) {
    const h = terrainH(x, z); if (h > bh && !underground(x, z, h + 1, h)) { bh = h; best = { x, z }; }
  }
  return best;
}
function setupCorona() {
  corona = { t: V.dur || 240, move: V.move || 60, zones: [], vis: [], zone: null, gen: 0, R: V.R || CORONA_R, n: V.zones || CORONA_N, fixedZ: !!V.fixed };
  coronaMove(true);
  scatterOrbsCoins(0, 140);
  placeSpecials();
  for (const c of everyone) { const P = pick(POIS.filter((q) => !q.island)); const q = randomLand(P.x, P.z, (P.r || 20) + 20); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); c.score = 0; c.cAcc = 0; }
  yaw = player.yaw; pitch = -0.15; camDist = 4.2;
  bigMap = false; $('mapbox').classList.remove('big');
  banner(variantInfo().n, 4, '', corona.fixedZ ? 'Hay un solo círculo, en lo más alto de la isla: defendelo' : `Hay ${corona.n} círculos dorados: adentro de cualquiera sumás un punto por segundo`);
  feed('Los círculos se mudan cada minuto a lugares cercanos · con clic empujás a los demás (sin lastimar)', true);
}
/* el círculo más cercano a un jugador (para el mapa, los bots y el HUD) */
function coronaNearest(c) {
  let best = corona.zones[0], bd = 1e9;
  for (const Z of corona.zones) { const d = Math.hypot(Z.x - c.pos.x, Z.z - c.pos.z); if (d < bd) { bd = d; best = Z; } }
  return best;
}
function updateCorona(dt) {
  corona.t -= dt; corona.move -= dt;
  if (corona.move <= 0 && corona.t > 12) coronaMove(false);
  for (const V of corona.vis) { V.crown.rotation.y += dt * 1.2; V.crown.position.y = 9 + Math.sin(time * 2) * 0.6; }
  for (const c of everyone) {
    if (!real(c) || !c.alive || c.state === 'blimp') { c.inZone = false; continue; }
    c.inZone = corona.zones.some((Z) => Math.hypot(c.pos.x - Z.x, c.pos.z - Z.z) < corona.R && Math.abs(c.pos.y - Z.y) < 14);
    if (c.inZone) { c.cAcc = (c.cAcc || 0) + dt; if (c.cAcc >= 1) { c.cAcc -= 1; c.score++; if (c.isPlayer) ecoGain(1); } }
  }
  if (corona.t <= 0 && !matchOver) { matchOver = true; endTimer = 1.5; result = { place: placeOf(player) }; banner('¡Tiempo!', 2); }
}
/* empujón amistoso (no lastima: solo te corre unos metros) */
function shove(c) {
  if (c.tagCd > 0 || c.frozenT > 0) return false;
  c.swingT = c.swingDur = 0.32; c.tagCd = 0.7;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let best = null, bd = 2.8 + abilV(c, 'atrapar');
  for (const t of everyone) {
    if (t === c || !t.alive || t.state === 'blimp' || (t.isClone && !t.decoy) || friendly(c, t) || t.escT > 0) continue;
    if (!c.isPlayer && t.capaT > 0) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(t.pos.y - c.pos.y) > 2 || ((dx * fx + dz * fz) / (d || 1) < 0.2 && d > 1.2)) continue;
    bd = d; best = t;
  }
  if (!best) return false;
  const dx = best.pos.x - c.pos.x, dz = best.pos.z - c.pos.z, d = Math.hypot(dx, dz) || 1;
  knock(best, V3(dx / d, 0, dz / d), 17, 5);
  GX.fx.ring(V3(best.pos.x, best.pos.y + 1, best.pos.z), 1.4, 0xffd23f, 0.35);
  if (c.isPlayer) stats.tags++;
  if (best.isPlayer) banner(`¡${esc(dispName(c))} te empujó!`, 1);
  return true;
}
function thinkCorona(b) {
  const ai = b.ai;
  /* cada bot elige un círculo (casi siempre el más cercano) y lo cambia cuando se mudan */
  if (ai.cGen !== corona.gen || !corona.zones[ai.cz]) { ai.cGen = corona.gen; const nz = corona.zones.indexOf(coronaNearest(b)); ai.cz = Math.random() < 0.7 ? nz : Math.floor(Math.random() * corona.zones.length); ai.goal = null; }
  const Z = corona.zones[ai.cz];
  grabNear(b);
  const d = Math.hypot(Z.x - b.pos.x, Z.z - b.pos.z);
  if (d > corona.R * 0.75 || !ai.goal || ai.arrived || time > ai.goalExp) { const a = rand(0, 6.28), r = rand(0, corona.R * 0.6); goalTo(ai, Z.x + Math.cos(a) * r, Z.z + Math.sin(a) * r, undefined, 'move', null, d > 40 ? 25 : 4); }
  ai.sprint = d > 10;
  if (d > 70 && Math.random() < 0.08) botUse(b, 'turbo') || botUse(b, 'patineta') || botUse(b, 'jetpack') || botUse(b, 'alas') || botUse(b, 'botas');
  if (d < corona.R + 2) {
    let o = null, od = 2.7;
    for (const t of everyone) { if (t === b || !t.alive || !real(t) || t.capaT > 0) continue; const dd = dist2(b, t); if (dd < od) { od = dd; o = t; } }
    if (o && Math.random() < 0.25 + b.pers.tag * 0.35) { b.yaw = Math.atan2(o.pos.x - b.pos.x, o.pos.z - b.pos.z); shove(b); }
    if (o && Math.random() < 0.12) { b._gDir = 1; botUse(b, 'soplador') || botUse(b, 'banana') || botUse(b, 'gelatina'); }
  }
}

/* ---------- Mancha Congelada: dos equipos ---------- */
const TEAM_N = ['Rojo', 'Azul'], TEAM_HEX = [0xff5a5a, 0x4aa8ff], TEAM_CSS = ['#ff7a7a', '#6ab8ff'];
const TEAM_SYMBOL = ['◆', '●'];
const TEAM_MARK = [
  new THREE.TorusGeometry(0.65, 0.065, 6, 4),
  new THREE.TorusGeometry(0.55, 0.065, 6, 28),
];
const TEAM_MARK_MAT = TEAM_HEX.map((color) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), toneMapped: false }));
const TEAM_MARK_LEGEND = 'rombo rojo · círculo azul';
function addTeamMark(c) {
  for (const g of TEAM_MARK) g.userData.shared = true;
  const mark = new THREE.Mesh(TEAM_MARK[c.team], TEAM_MARK_MAT[c.team]);
  mark.rotation.x = Math.PI / 2;
  mark.position.y = 0.07;
  c.h.root.add(mark);
  c.teamRing = mark;
}
/* Mancha Congelada: mantené el clic 2 s para armar una bola de nieve; al soltar, si le pega a un rival lo congela 10 s.
   Para salvar a un compañero: mantené clic derecho (o E) 2 s y tirale calor. Los escudos de nieve aguantan 3 tiros. */
const CONG_CHARGE = 2, CONG_ICE = 10, CONG_SHIELD = 3, BALL_SPEED = 34, BALL_G = 9;
let mouseRight = false;
/* bola de nieve apretada a mano: irregular, con terrones */
const BALL_GEO = (() => { const g = new THREE.IcosahedronGeometry(0.2, 3), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 41) * Math.sin(v.y * 37 + 1.3) * Math.sin(v.z * 43 + 2.1), k = 1 + n * 0.07 + Math.sin(v.x * 13 + v.z * 9) * 0.035; p.setXYZ(i, v.x * k, v.y * k * 0.96, v.z * k); } g.computeVertexNormals(); g.userData.shared = true; return g; })();
const SNOW_MAT = new THREE.MeshStandardMaterial({ color: 0xeef3f7, roughness: 0.93, metalness: 0, emissive: 0x2a3e4c, emissiveIntensity: 0.18, flatShading: false });
const HEAT_MAT = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.55, 0.45), toneMapped: false });
const SHIELD_GEO = new THREE.SphereGeometry(1.05, 22, 16); SHIELD_GEO.userData.shared = true;
function setupCongelados() {
  cong = { t: V.dur || 240, left: [50, 50], pts: [0, 0], balls: [], shields: [] };
  const all = everyone.filter(real).sort(() => Math.random() - 0.5);
  all.forEach((c, i) => {
    c.team = i % 2; c.iced = false; c.score = 0; c.snowShield = 0; c.chg = null; c.iceLeft = 0;
    addTeamMark(c);
    const x = (c.team ? 1 : -1) * CITY.P * 1.5 + rand(-3.5, 3.5), z = rand(-CITY.P * 2, CITY.P * 2);
    placeOnGround(c, x, z); c.yaw = c.team ? -Math.PI / 2 : Math.PI / 2; c.protT = 5;
  });
  for (let i = 0; i < 160; i++) { const q = pick(Math.random() < 0.5 ? hideSpots : bushSpots); if (q) coinF.add(q.x + rand(-1, 1), q.y, q.z + rand(-1, 1), 1); }
  for (let i = 0; i < 14; i++) spawnSnowShield();
  placeSpecials();
  yaw = player.yaw; pitch = -0.15; camDist = 4.2;
  bigMap = false; $('mapbox').classList.remove('big');
  document.querySelector('.te').innerHTML = 'Calor<br>mantener';
  banner('Mancha Congelada', 5, '', `Equipo ${TEAM_N[player.team]} · Mantené el clic 2 s y soltá: la bola de nieve congela 10 s`);
  feed(`Tu equipo: <b style="color:${TEAM_CSS[player.team]}">${TEAM_N[player.team]}</b> · ${TEAM_MARK_LEGEND}`, true, true);
  feed(`Para salvar a un compañero congelado: mantené <b>clic derecho</b> (o <b>E</b>) 2 s y tirale calor · Los escudos de nieve aguantan ${CONG_SHIELD} tiros`, true, true);
}
let ICE_SHIELD = null;
function spawnSnowShield(S) {
  const q = cityStreet(), y = groundHeight(q.x, q.z, terrainH(q.x, q.z) + 2) + 1.1;
  if (!S) {
    /* escudo redondo de hielo: disco translúcido, borde escarchado, umbo y un copo grabado */
    const g = new THREE.Group();
    if (!ICE_SHIELD) ICE_SHIELD = {
      ice: new THREE.MeshStandardMaterial({ color: 0xcfeefa, roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.72, emissive: 0x2a6a8a, emissiveIntensity: 0.25 }),
      frost: new THREE.MeshStandardMaterial({ color: 0xf6fbff, roughness: 0.9 }),
      disc: new THREE.CylinderGeometry(0.5, 0.5, 0.07, 40), rim: new THREE.TorusGeometry(0.5, 0.045, 10, 40), boss: new THREE.SphereGeometry(0.11, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), arm: new THREE.BoxGeometry(0.03, 0.012, 0.66),
    };
    const I = ICE_SHIELD, face = new THREE.Group(); face.rotation.x = Math.PI / 2; g.add(face);
    face.add(new THREE.Mesh(I.disc, I.ice)); const rim = new THREE.Mesh(I.rim, I.frost); rim.rotation.x = Math.PI / 2; face.add(rim);
    const boss = new THREE.Mesh(I.boss, I.frost); boss.position.y = 0.035; face.add(boss);
    for (let k = 0; k < 3; k++) { const arm = new THREE.Mesh(I.arm, I.frost); arm.position.y = 0.04; arm.rotation.y = k * Math.PI / 3; face.add(arm); }
    for (const m of [I.disc, I.rim, I.boss, I.arm]) m.userData.shared = true;
    world.add(g);
    S = { g, cd: 0 }; cong.shields.push(S);
  }
  S.x = q.x; S.y = y; S.z = q.z; S.cd = 0; S.g.visible = true; S.g.position.set(q.x, y, q.z);
  return S;
}
function setShieldLook(c) {
  if (!(c.snowShield > 0)) { if (c.shieldMesh) { c.h.root.remove(c.shieldMesh); c.shieldMesh.material.dispose(); c.shieldMesh = null; } return; }
  if (!c.shieldMesh) { c.shieldMesh = new THREE.Mesh(SHIELD_GEO, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.6, 2.2), transparent: true, depthWrite: false, toneMapped: false })); c.shieldMesh.position.y = 1.0; c.h.root.add(c.shieldMesh); }
  c.shieldMesh.material.opacity = 0.08 + 0.06 * c.snowShield;
}
function shieldHit(t) {
  t.snowShield--; setShieldLook(t);
  GX.fx.sparks(V3(t.pos.x, t.pos.y + 1.1, t.pos.z), 30, 0xcff6ff, 6, 0.1, 2, 0.6); GX.fx.ring(V3(t.pos.x, t.pos.y + 1, t.pos.z), 1.4, 0x9fe8ff, 0.4);
  if (t.isPlayer) banner(t.snowShield ? `Tu escudo frenó la bola · le quedan ${t.snowShield}` : 'Se rompió tu escudo', 1.4);
}
function iceUp(t, by) {
  if (t.iced || t.escT > 0 || t.protT > 0) return false;
  if (t.snowShield > 0) { shieldHit(t); return false; }
  t.iced = true; t.iceLeft = V.iceT || CONG_ICE; t.frozenT = 9999; t.iceT = 9999; t.vel.x = t.vel.z = 0; endDisguise(t); endCharge(t);
  showIce(t);
  GX.fx.sparks(V3(t.pos.x, t.pos.y + 1, t.pos.z), 24, 0x9fe8ff, 6, 0.15, 2, 0.8);
  if (by) { by.score = (by.score || 0) + 1; if (cong && by.team !== undefined) cong.pts[by.team]++; if (by.isPlayer) { stats.tags++; ecoGain(10); } }
  if (t.isPlayer) banner('¡Te congelaron!', 2.2, '', `En ${V.iceT || CONG_ICE} s te descongelás solo, o antes si un compañero te tira calor`);
  if (by && (by.isPlayer || t.isPlayer)) feed(`${dispName(by)} congeló a ${dispName(t)}`);
  return true;
}
function thaw(t, by) {
  if (!t.iced) return false;
  t.iced = false; t.iceLeft = 0; t.frozenT = 0; t.iceT = 0; t.protT = 3;
  GX.fx.ring(V3(t.pos.x, t.pos.y + 0.2, t.pos.z), 2, 0xfff0a0, 0.5, true);
  if (by && by.isPlayer) { stats.outs++; ecoGain(12); banner(`¡Salvaste a ${esc(dispName(t))}!`, 1.4); }
  if (t.isPlayer) banner(by ? '¡Te descongelaron!' : '¡Ya te descongelaste!', 1.6, '', by ? `Gracias, ${esc(dispName(by))}` : 'Tenés 3 s de protección');
  return true;
}
function startCharge(c, kind) { endCharge(c); const m = new THREE.Mesh(BALL_GEO, kind === 'nieve' ? SNOW_MAT : HEAT_MAT); m.scale.setScalar(0.3); world.add(m); c.chg = { kind, t: 0, mesh: m }; }
function endCharge(c) { if (c.chg) { if (c.chg.mesh.parent) c.chg.mesh.parent.remove(c.chg.mesh); c.chg = null; } }
function chargeLook(c) {
  const k = Math.min(1, c.chg.t / CONG_CHARGE), f = fwd(c, 0.45), rx = -Math.cos(c.yaw) * 0.3, rz = Math.sin(c.yaw) * 0.3;
  const m = c.chg.mesh; m.position.set(c.pos.x + f.x + rx, c.pos.y + 1.35 + Math.sin(time * 6) * 0.02, c.pos.z + f.z + rz); m.scale.setScalar(0.3 + 0.7 * k);
  if (k >= 1 && Math.random() < 0.25) GX.fx.sparks(m.position.clone(), 1, c.chg.kind === 'nieve' ? 0xeaffff : 0xffe28a, 1, 0.05, 0, 0.25);
}
/* tira la bola: el jugador hacia la mira; los bots hacia donde va a estar el otro (con un poco de error) */
function throwSnow(c, kind, T) {
  const f = fwd(c, 0.6), from = V3(c.pos.x + f.x, c.pos.y + 1.5, c.pos.z + f.z);
  let aim;
  if (c.isPlayer) {
    const a = aimRay(), A = assistAim(a, 45, 2.2, (t) => real(t) && t.team !== undefined && (kind === 'nieve' ? t.team !== c.team && !t.iced : t.team === c.team && t.iced));
    if (A) { const tt = Math.hypot(A.pos.x - from.x, A.pos.z - from.z) / BALL_SPEED; aim = V3(A.pos.x + A.vel.x * tt, A.pos.y + 1, A.pos.z + A.vel.z * tt); }
    else { const h = castRay(a.o, a.d, 70, c, false); aim = h && h.point ? h.point.clone() : a.o.clone().addScaledVector(a.d, 60); }
  }
  else {
    const d0 = Math.hypot(T.pos.x - from.x, T.pos.z - from.z), tt = d0 / BALL_SPEED, err = (0.6 + (1 - (c.pers ? c.pers.tag : 0.5)) * 1.8) * Math.min(1, d0 / 20);
    aim = V3(T.pos.x + T.vel.x * tt + rand(-err, err), T.pos.y + 1, T.pos.z + T.vel.z * tt + rand(-err, err));
  }
  const dv = aim.clone().sub(from), L = Math.max(1, dv.length()), tt = L / BALL_SPEED;
  const v = dv.divideScalar(L).multiplyScalar(BALL_SPEED); v.y += 0.5 * BALL_G * tt;
  const mesh = new THREE.Mesh(BALL_GEO, kind === 'nieve' ? SNOW_MAT : HEAT_MAT); mesh.position.copy(from); world.add(mesh);
  cong.balls.push({ kind, p: from, v, owner: c, life: 2.6, mesh });
  c.swingT = c.swingDur = 0.32; c.yaw = Math.atan2(aim.x - c.pos.x, aim.z - c.pos.z);
  const vv = volAt(c.pos); if (vv > 0.03) { sNoise(0.1 * vv, 0.18, kind === 'nieve' ? 2600 : 1400); sTone(kind === 'nieve' ? 500 : 700, 0.15, 0.04 * vv, 'triangle', 250); }
}
function ballSplat(B) {
  if (B.kind === 'nieve') { GX.fx.puff(B.p.clone(), 0xf4fbff, 1.2, 0.5, 0.2, 0.6); GX.fx.sparks(B.p.clone(), 14, 0xeaffff, 3, 0.08, 4, 0.5); }
  else GX.fx.sparks(B.p.clone(), 18, 0xffd27a, 3, 0.09, 1, 0.6);
  if (B.mesh.parent) B.mesh.parent.remove(B.mesh);
}
function updateCongelados(dt) {
  cong.t -= dt;
  /* el jugador: clic (con la mano) = nieve · clic derecho o E = calor */
  const p = player;
  if (p && p.alive && !p.iced && !paused) {
    const hg = held(p), want = mouseDown && !(hg && hg.kind === 'g') ? 'nieve' : (mouseRight || keys.KeyE) ? 'calor' : null;
    if (want && (!p.chg || p.chg.kind !== want)) startCharge(p, want);
    if (!want && p.chg) { if (p.chg.t >= CONG_CHARGE) throwSnow(p, p.chg.kind); endCharge(p); }
  }
  for (const c of everyone) {
    if (c.chg) { if (c.iced || !c.alive) endCharge(c); else { c.chg.t += dt; chargeLook(c); } }
    if (c.iced) { c.iceLeft -= dt; if (c.iceLeft <= 0) thaw(c, null); }
  }
  const ch = $('charge');
  if (ch) { const on = !!(p && p.chg); ch.hidden = !on; if (on) { const k = Math.min(1, p.chg.t / CONG_CHARGE); ch.style.setProperty('--k', k.toFixed(3)); ch.dataset.kind = p.chg.kind; ch.querySelector('span').textContent = k >= 1 ? '¡Soltá!' : p.chg.kind === 'nieve' ? 'Nieve' : 'Calor'; } }
  /* bolas en vuelo */
  for (let i = cong.balls.length - 1; i >= 0; i--) {
    const B = cong.balls[i]; B.life -= dt;
    const prev = B.p.clone(); B.v.y -= BALL_G * dt; B.p.addScaledVector(B.v, dt);
    let done = B.life <= 0;
    const seg = B.p.clone().sub(prev), L2 = Math.max(1e-6, seg.lengthSq());
    if (!done) for (const t of everyone) {
      if (t === B.owner || !t.alive || !real(t) || t.team === undefined) continue;
      const foe = t.team !== B.owner.team;
      if (B.kind === 'nieve' ? !foe || t.iced : foe || !t.iced) continue;
      const R0 = B.kind === 'nieve' ? 0.62 : 0.9; let near = false;
      for (const oy of [0.45, 1, 1.55]) { const c0 = V3(t.pos.x, t.pos.y + oy, t.pos.z), u = clamp(c0.clone().sub(prev).dot(seg) / L2, 0, 1); if (c0.distanceTo(prev.clone().addScaledVector(seg, u)) <= R0) { near = true; break; } }
      if (!near) continue;
      const c0 = V3(t.pos.x, t.pos.y + 1, t.pos.z);
      if (B.kind === 'nieve') { if (t.snowShield > 0) shieldHit(t); else if (t.escT > 0 || t.protT > 0) GX.fx.ring(c0, 1.4, 0xffffff, 0.3); else iceUp(t, B.owner); }
      else thaw(t, B.owner);
      done = true; break;
    }
    if (!done) {
      if (B.p.y <= groundHeight(B.p.x, B.p.z, prev.y + 0.5)) done = true;
      else { const L = Math.sqrt(L2), h = castRay(prev, seg.clone().divideScalar(L), L, B.owner, false); if (h && h.point) { B.p.copy(h.point); done = true; } }
    }
    if (done) { ballSplat(B); cong.balls.splice(i, 1); }
    else { B.mesh.position.copy(B.p); if (B.kind === 'calor' && Math.random() < dt * 30) GX.fx.sparks(B.p.clone(), 1, 0xffd27a, 0.5, 0.06, 0, 0.3); }
  }
  /* escudos de nieve */
  for (const S of cong.shields) {
    if (S.cd > 0) { S.cd -= dt; if (S.cd <= 0) spawnSnowShield(S); continue; }
    S.g.rotation.y += dt * 1.2; S.g.position.y = S.y + 0.15 + Math.sin(time * 2 + S.x) * 0.12;
    for (const c of everyone) {
      if (!c.alive || !real(c) || c.team === undefined || c.iced || (c.snowShield || 0) >= CONG_SHIELD) continue;
      if (Math.hypot(c.pos.x - S.x, c.pos.z - S.z) < 1.6 && Math.abs(c.pos.y + 1 - S.y) < 2) {
        c.snowShield = CONG_SHIELD; setShieldLook(c); S.g.visible = false; S.cd = 18;
        GX.fx.ring(V3(S.x, S.y, S.z), 1.8, 0x9fe8ff, 0.5);
        if (c.isPlayer) banner('¡Escudo de nieve!', 1.4, '', `Aguanta ${CONG_SHIELD} bolas`);
        break;
      }
    }
  }
  const left = [0, 0];
  for (const c of everyone) if (real(c) && c.team !== undefined && !c.iced) left[c.team]++;
  cong.left = left;
  if (!matchOver && (left[0] === 0 || left[1] === 0 || cong.t <= 0)) {
    matchOver = true; endTimer = 2.2;
    const win = left[0] === 0 ? 1 : left[1] === 0 ? 0 : cong.pts[0] === cong.pts[1] ? -1 : cong.pts[0] > cong.pts[1] ? 0 : 1;
    result = { win, left: left.slice(), pts: cong.pts.slice() };
    endCharge(p);
    if ($('charge')) $('charge').hidden = true;
    banner(win < 0 ? '¡Empate!' : `¡Ganó el equipo ${TEAM_N[win]}!`, 3, win === player.team ? 'rqb' : '');
  }
}
function thinkCongelados(b) {
  const ai = b.ai;
  if (b.iced) { ai.goal = null; return; }
  grabNear(b);
  let mate = null, md = 30, foe = null, fd = 70;
  for (const t of everyone) {
    if (t === b || !t.alive || !real(t) || t.team === undefined) continue;
    const d = dist2(b, t);
    if (t.team === b.team) { if (t.iced && d < md) { md = d; mate = t; } }
    else if (!t.iced && t.capaT <= 0 && t.protT <= 0 && d < fd) { fd = d; foe = t; }
  }
  /* sin escudo, si hay uno cerca y no hay peligro, lo va a buscar */
  if (!(b.snowShield > 0) && (!foe || fd > 16)) {
    let sh = null, sd = 28; for (const S of cong.shields) if (S.cd <= 0) { const d = Math.hypot(S.x - b.pos.x, S.z - b.pos.z); if (d < sd) { sd = d; sh = S; } }
    if (sh) { goalTo(ai, sh.x, sh.z, undefined, 'move', null, 3); ai.sprint = true; return; }
  }
  const saving = mate && (!foe || md < fd * (1.25 - b.pers.tag * 0.5));
  const T = saving ? mate : foe, d = saving ? md : fd, kind = saving ? 'calor' : 'nieve';
  if (T) {
    /* se acerca hasta tenerlo a tiro, y de cerca se mueve de costado para que no le peguen */
    if (d > 18) { goalTo(ai, T.pos.x, T.pos.z, T.pos.y, 'move', null, 2); ai.sprint = d > 26; }
    else if (!ai.goal || ai.arrived || time > ai.goalExp) { const a = Math.atan2(b.pos.x - T.pos.x, b.pos.z - T.pos.z) + (Math.random() < 0.5 ? 1 : -1) * rand(0.6, 1.2), r = saving ? 8 : rand(9, 14); goalTo(ai, T.pos.x + Math.sin(a) * r, T.pos.z + Math.cos(a) * r, undefined, 'move', null, 1.5); ai.sprint = false; }
    if (d < 26 && los(b, T)) {
      if (!b.chg || b.chg.kind !== kind) startCharge(b, kind);
      if (b.chg.t >= CONG_CHARGE + (b.chgWait ?? (b.chgWait = rand(0.05, 0.6)))) { throwSnow(b, kind, T); endCharge(b); b.chgWait = undefined; }
    }
    if (!saving && d < 20 && Math.random() < 0.02 && los(b, foe)) { b._gT = foe; b.yaw = Math.atan2(foe.pos.x - b.pos.x, foe.pos.z - b.pos.z); botUse(b, 'hielo'); }
    else if (d > 26 && Math.random() < 0.04) botUse(b, 'turbo') || botUse(b, 'botas');
    return;
  }
  if (b.chg && b.chg.t < CONG_CHARGE) endCharge(b);
  if (!ai.goal || ai.arrived || time > ai.goalExp) {
    const ts = everyone.filter((t) => real(t) && t.alive && t.team !== undefined && t.team !== b.team && !t.iced);
    const t = ts.length ? pick(ts) : null;
    if (t) goalTo(ai, t.pos.x + rand(-8, 8), t.pos.z + rand(-8, 8), undefined, 'move', null, 8);
    ai.sprint = Math.random() < 0.6;
  }
}

/* ================= TRES MODOS MÁS ================= */
let papa = null, flag = null, stars = null;
const cityStreet = () => { const side = randi(0, 3), t = rand(-CITY.P * 2.5, CITY.P * 2.5), o = CITY.P * (randi(0, 2) + 0.5) * (Math.random() < 0.5 ? -1 : 1); return side < 2 ? { x: t, z: o } : { x: o, z: t }; };

/* ---------- Papa Caliente: el que la tiene cuando se quema, queda afuera ---------- */
const potatoSkin = (() => {
  const geo = new THREE.SphereGeometry(0.28, 36, 22);
  const p = geo.attributes.position, colors = [], embers = [];
  const eyes = [
    [-.82,.32,.46],[.60,-.44,.65],[.54,.73,-.42],[-.1,-.65,-.77],
    [-.30,.92,.23],[.70,.20,.69],[-.63,-.57,.58],
  ].map(v => new THREE.Vector3(...v).normalize());
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const grain = Math.sin(x*102 + y*91) * Math.cos(88*z - y*37);
    const mottling = Math.sin(x*24 + z*31) * Math.cos(y*39 - z*24);
    let eye = 0;
    for (const n of eyes) eye = Math.max(eye, smooth(.96,.9995,(x*n.x + y*n.y + z*n.z)/.28));
    const k = 1 + .072*Math.sin(x*15+y*8) + .047*Math.cos(z*22-y*7) - eye*.071;
    p.setXYZ(i,x*k,y*k+x*x*.38,z*k);
    const tint = .95 + grain*.12 + mottling*.21 - eye*.54;
    colors.push(.46*tint,.244*tint,.099*tint);
    embers.push(.13 + .84*eye + .34*smooth(.48,.91,mottling));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('ember', new THREE.Float32BufferAttribute(embers, 1));
  geo.computeVertexNormals();
  return geo;
})();
function bakedPotato(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float ember; varying float vEmber;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmber = ember;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vEmber;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= (0.38 + vEmber * 0.63);');
}
function potatoMesh() {
  const g = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, color: 0xe8dbc8, emissive: 0xe14308, emissiveIntensity: .9, roughness: .83,
  });
  material.onBeforeCompile = bakedPotato;
  const m = new THREE.Mesh(potatoSkin, material);
  m.rotation.z = 0.32;
  m.scale.set(1.25, 0.9, 0.9); g.add(m); g.position.y = 2.55; g.userData.m = m;
  return g;
}
function giveHot(c, from) {
  c.hot = true; c.passCd = 0.8; if (!c.potato) { c.potato = potatoMesh(); c.h.root.add(c.potato); }
  c.potato.visible = true;
  if (from) { from.hot = false; if (from.potato) from.potato.visible = false; from.protT = Math.max(from.protT, 1.2); }
  if (c.isPlayer) banner('¡TENÉS LA PAPA!', 1.4, 'rsb', 'Tocá a alguien para pasársela');
  if (from && from.isPlayer) banner('¡Te la sacaste de encima!', 1);
}
function newPotatoRound() {
  const alive = everyone.filter((c) => real(c) && c.alive);
  for (const c of alive) { c.hot = false; if (c.potato) c.potato.visible = false; }
  const n = Math.max(1, Math.ceil(alive.length / (V.per || 12)));
  alive.sort(() => Math.random() - 0.5).slice(0, n).forEach((c) => giveHot(c, null));
  papa.round++; papa.t = V.round || Math.max(14, 26 - papa.round);
  feed(`Ronda ${papa.round}: ${n} papa${n > 1 ? 's' : ''} caliente${n > 1 ? 's' : ''}`, true);
}
function setupPapa() {
  papa = { t: 26, round: 0 };
  for (const c of everyone) { const q = cityStreet(); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); c.hot = false; }
  for (let i = 0; i < 140; i++) { const q = pick(Math.random() < 0.5 ? hideSpots : bushSpots); if (q) coinF.add(q.x + rand(-1, 1), q.y, q.z + rand(-1, 1), 1); }
  placeSpecials();
  yaw = player.yaw; pitch = -0.15; camDist = 4.2; bigMap = false; $('mapbox').classList.remove('big');
  newPotatoRound();
  banner('Papa Caliente', 4, '', 'Si se quema mientras la tenés, quedás afuera. ¡Pasala tocando a alguien!');
}
function passPotato(c) {
  if (c.tagCd > 0 || c.frozenT > 0) return false;
  c.swingT = c.swingDur = 0.3; c.tagCd = 0.4;
  if (!c.hot || c.passCd > 0) return false;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let best = null, bd = TAG_R + 0.4 + abilV(c, 'atrapar');
  for (const t of everyone) {
    if (t === c || !t.alive || !real(t) || t.hot || t.protT > 0 || t.escT > 0 || (!c.isPlayer && t.capaT > 0)) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(t.pos.y - c.pos.y) > 2.2 || ((dx * fx + dz * fz) / (d || 1) < 0.1 && d > 1.3)) continue;
    bd = d; best = t;
  }
  if (!best) return false;
  giveHot(best, c);
  if (c.isPlayer) stats.tags++;
  return true;
}
function updatePapa(dt) {
  papa.t -= dt;
  for (const c of everyone) {
    if (c.passCd > 0) c.passCd -= dt;
    if (c.hot && c.potato) { const k = 1 + Math.sin(time * (8 + (26 - papa.t))) * 0.12; c.potato.scale.setScalar(k); c.potato.userData.m.material.emissiveIntensity = 0.6 + (1 - papa.t / 26) * 1.6; if (Math.random() < dt * 8) GX.fx.sparks(V3(c.pos.x, c.pos.y + 2.6, c.pos.z), 2, 0xff9a2a, 1.5, 0.08, 2, 0.4); }
  }
  if (matchOver) return;
  if (papa.t <= 0) {
    for (const c of everyone) if (c.hot && c.alive) { c.hot = false; if (c.potato) c.potato.visible = false; GX.fx.boom(V3(c.pos.x, c.pos.y + 1.5, c.pos.z), 3, 0xff9a2a, 'wave'); knockOut(c, null, 'papa'); }
    if (aliveCount() > 1) newPotatoRound();
  }
  const n = aliveCount();
  if (n <= 1 && !matchOver) { matchOver = true; endTimer = 2.5; result = { win: player.alive, place: player.alive ? 1 : player.place }; banner(player.alive ? '¡Ganaste la Papa Caliente!' : 'Fin de la papa', 3, player.alive ? 'rqb' : ''); }
}
function thinkPapa(b) {
  const ai = b.ai; grabNear(b);
  if (b.hot) {
    let t = null, td = 40;
    for (const o of everyone) { if (o === b || !o.alive || !real(o) || o.hot || o.protT > 0 || o.capaT > 0) continue; const d = dist2(b, o); if (d < td) { td = d; t = o; } }
    if (t) { goalTo(ai, t.pos.x, t.pos.z, t.pos.y, 'move', null, 2); ai.sprint = true; if (td < TAG_R + 0.3) { b.yaw = Math.atan2(t.pos.x - b.pos.x, t.pos.z - b.pos.z); passPotato(b); } if (td > 10 && Math.random() < 0.1) botUse(b, 'turbo') || botUse(b, 'botas'); }
    return;
  }
  let h = null, hd = 16;
  for (const o of everyone) { if (o === b || !o.alive || !o.hot) continue; const d = dist2(b, o); if (d < hd) { hd = d; h = o; } }
  if (h) { const dx = b.pos.x - h.pos.x, dz = b.pos.z - h.pos.z, d = Math.hypot(dx, dz) || 1; goalTo(ai, b.pos.x + (dx / d) * 18, b.pos.z + (dz / d) * 18, undefined, 'move', null, 2); ai.sprint = true; return; }
  if (!ai.goal || ai.arrived || time > ai.goalExp) { const q = cityStreet(); goalTo(ai, q.x, q.z, undefined, 'move', null, 10); ai.sprint = false; }
}

/* ---------- Atrapá la Bandera: rojos contra azules en la ciudad ---------- */
const flagPaint = new Map();
let flagWeave;
function flagMaterial(team) {
  if (flagPaint.has(team)) return flagPaint.get(team);
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 244;
  const ctx = canvas.getContext('2d'), { width, height } = canvas;
  const color = new THREE.Color(TEAM_HEX[team]);
  ctx.fillStyle = color.clone().multiplyScalar(.72).getStyle();
  ctx.fillRect(0,0,width,height);
  ctx.fillStyle = color.getStyle();
  ctx.fillRect(14,9,width-22,height-18);
  ctx.strokeStyle = '#d9d4c3';
  ctx.globalAlpha = .76;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3,3]);
  ctx.strokeRect(10,6,width-16,height-12);
  ctx.setLineDash([]);
  ctx.globalAlpha = .95;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(width*.51,height*.26); ctx.lineTo(width*.67,height*.5);
  ctx.lineTo(width*.51,height*.74); ctx.lineTo(width*.35,height*.5);
  ctx.closePath(); ctx.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (!flagWeave) {
    flagWeave = GX.T.fabric.nmap.clone();
    flagWeave.repeat.set(3.8,2.5);
    flagWeave.needsUpdate = true;
  }
  const material = new THREE.MeshStandardMaterial({
    map, normalMap: flagWeave, normalScale: new THREE.Vector2(.29,.29),
    emissive: TEAM_HEX[team], emissiveIntensity: .11, roughness: .91, side: THREE.DoubleSide,
  });
  flagPaint.set(team, material);
  return material;
}
function flagMesh(team) {
  const g = new THREE.Group(), col = TEAM_HEX[team];
  const alloy = new THREE.MeshStandardMaterial({ color: 0xa5a9a9, metalness: .73, roughness: .36 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.029,.038,2.6,12), alloy);
  pole.position.y = 1.3; pole.castShadow = true; g.add(pole);
  const fabric = new THREE.PlaneGeometry(1.1, 0.7, 20, 10);
  const cloth = new THREE.Mesh(fabric, flagMaterial(team));
  cloth.position.set(.044,2.2,0); cloth.castShadow = cloth.receiveShadow = true; g.add(cloth);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(.052,12,8),alloy);
  finial.position.y = 1.318; finial.scale.y = 1.22; pole.add(finial);
  const collar = new THREE.CylinderGeometry(.037,.039,.025,12);
  const eyelet = new THREE.TorusGeometry(.024,.005,6,12);
  for (const y of [.59,1.20]) {
    const mount = new THREE.Mesh(collar,alloy);
    mount.position.y = y; pole.add(mount);
    const link = new THREE.Mesh(eyelet,alloy);
    link.position.set(.036,y,0); pole.add(link);
  }
  const end = new THREE.Mesh(new THREE.CylinderGeometry(.040,.043,.088,12),alloy);
  end.position.y = -1.26; pole.add(end);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.08, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.6), toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; g.add(ring);
  g.userData.cloth = cloth; g.userData.ring = ring;
  return g;
}
function setupBandera() {
  flag = { t: V.dur || 300, win: V.win || 3, score: [0, 0], f: [], picks: 0, drops: 0, maxD: 0, zoneR: 34 };
  const all = everyone.filter(real).sort(() => Math.random() - 0.5);
  all.forEach((c, i) => {
    c.team = i % 2; c.score = 0; c.flagRole = ['att', 'def', 'att', 'mid', 'att', 'att', 'def'][i % 7];
    addTeamMark(c);
  });
  for (const team of [0, 1]) {
    const x = (team ? 1 : -1) * CITY.P * 1.5, z = CITY.P * 0.5, y = groundAt(x, z, 10);
    const mesh = flagMesh(team); mesh.position.set(x, y, z); world.add(mesh);
    const base = flagMesh(team); base.userData.cloth.visible = false; base.children[0].visible = false; base.position.set(x, y, z); world.add(base);
    const zone = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshBasicMaterial({ color: TEAM_HEX[team], transparent: true, opacity: 0.16, depthWrite: false })); zone.rotation.x = -Math.PI / 2; zone.position.set(x, y + 0.08, z); world.add(zone);
    flag.f[team] = { team, home: V3(x, y, z), pos: V3(x, y, z), carrier: null, dropped: false, dropT: 0, mesh };
  }
  for (const c of all) { const H = flag.f[c.team].home; placeOnGround(c, H.x + (c.team ? 1 : -1) * rand(4, 18), H.z + rand(-CITY.P, CITY.P)); c.yaw = c.team ? -Math.PI / 2 : Math.PI / 2; c.protT = 4; }
  for (let i = 0; i < 140; i++) { const q = pick(Math.random() < 0.5 ? hideSpots : bushSpots); if (q) coinF.add(q.x + rand(-1, 1), q.y, q.z + rand(-1, 1), 1); }
  placeSpecials();
  yaw = player.yaw; pitch = -0.15; camDist = 4.2; bigMap = false; $('mapbox').classList.remove('big');
  banner('Atrapá la Bandera', 4.5, '', `Sos del equipo ${TEAM_N[player.team]}: traé la bandera rival a la zona de tu color. Gana el primero en llegar a 3`);
  feed('Al agarrar la bandera tenés 4 s de turbo y nadie te la puede sacar', true);
  feed(`Tu equipo: <b style="color:${TEAM_CSS[player.team]}">${TEAM_N[player.team]}</b> · ${TEAM_MARK_LEGEND} · tocá al que lleva tu bandera para que la suelte`, true, true);
}
function dropFlag(F, by) {
  const c = F.carrier; if (!c) return;
  flag.drops++; F.carrier = null; F.dropped = true; F.dropT = 15; F.pos.set(c.pos.x, groundAt(c.pos.x, c.pos.z, c.pos.y + 1), c.pos.z); c.carry = null; c.protT = Math.max(c.protT, 2);
  if (c.isPlayer) banner('¡Soltaste la bandera!', 1.4);
  if (by && by.isPlayer) { stats.tags++; ecoGain(15); banner(`¡Le sacaste la bandera a ${esc(dispName(c))}!`, 1.4); }
  feed(`${dispName(by || c)} hizo soltar la bandera ${TEAM_N[F.team].toLowerCase()}`);
}
function flagHome(F) { F.carrier = null; F.dropped = false; F.pos.copy(F.home); }
function touchFlag(c) {
  if (c.tagCd > 0 || c.frozenT > 0) return false;
  c.swingT = c.swingDur = 0.3; c.tagCd = 0.6;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let best = null, bd = TAG_R + 0.4 + abilV(c, 'atrapar');
  for (const t of everyone) {
    if (t === c || !t.alive || !real(t) || t.team === c.team || t.escT > 0 || t.protT > 0 || (!c.isPlayer && t.capaT > 0)) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(t.pos.y - c.pos.y) > 2.2 || ((dx * fx + dz * fz) / (d || 1) < 0.1 && d > 1.3)) continue;
    bd = d; best = t;
  }
  if (!best) return false;
  if (best.carry) { dropFlag(best.carry, c); return true; }
  knock(best, V3(best.pos.x - c.pos.x, 0, best.pos.z - c.pos.z).normalize(), 10, 3);
  return true;
}
function updateBandera(dt) {
  flag.t -= dt;
  for (const F of flag.f) {
    const own = F.team;
    if (F.carrier) { const c = F.carrier; if (!c.alive) { dropFlag(F, null); continue; } F.pos.set(c.pos.x, c.pos.y + 0.3, c.pos.z); }
    else if (F.dropped) { F.dropT -= dt; if (F.dropT <= 0) { flagHome(F); feed(`La bandera ${TEAM_N[own].toLowerCase()} volvió a su base`); } }
    F.mesh.position.copy(F.pos);
    const fabric = F.mesh.userData.cloth.geometry;
    const { position, uv } = fabric.attributes;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i), v = uv.getY(i), phase = u * 6.9 - time * 4 + v * 1.25;
      const wind = F.carrier ? .87 : .63 + .23*Math.sin(time*1.04+own);
      const edge = u*u;
      const wrinkle = Math.sin(phase*2.17 + v*4.5)*.027;
      position.setXYZ(i, u*(1.04 + .024*edge*Math.cos(phase)),
        (v-.5)*.7 - edge*(.235-.17*wind) + u*.044*Math.sin(phase+.8),
        u*(wind*.185*Math.sin(phase) + wrinkle));
    }
    position.needsUpdate = true;
    fabric.computeVertexNormals();
    F.mesh.userData.ring.visible = !F.carrier;
    if (F.carrier || matchOver) continue;
    for (const c of everyone) {
      if (!c.alive || !real(c) || c.team === undefined || c.frozenT > 0) continue;
      const d = Math.hypot(c.pos.x - F.pos.x, c.pos.z - F.pos.z); if (d > 1.8 || Math.abs(c.pos.y - F.pos.y) > 2.5) continue;
      if (c.team !== own && !c.carry && c.protT <= 0) { F.carrier = c; F.dropped = false; c.carry = F; c.protT = 4; c.turboT = Math.max(c.turboT, 4); flag.picks++; if (c.isPlayer) banner('¡Tenés la bandera!', 1.6, 'rqb', 'Llevala hasta la zona de tu color'); feed(`${dispName(c)} agarró la bandera ${TEAM_N[own].toLowerCase()}`); break; }
      if (c.team === own && F.dropped) { flagHome(F); if (c.isPlayer) { banner('¡Recuperaste tu bandera!', 1.4); ecoGain(10); } break; }
    }
  }
  /* captura: llegar a tu base con la bandera rival y la tuya en su lugar */
  for (const F of flag.f) {
    const c = F.carrier; if (!c || matchOver) continue;
    const mine = flag.f[c.team];
    flag.maxD = Math.max(flag.maxD, Math.hypot(c.pos.x - F.home.x, c.pos.z - F.home.z));
    if (Math.hypot(c.pos.x - mine.home.x, c.pos.z - mine.home.z) < flag.zoneR) {
      flag.score[c.team]++; c.score = (c.score || 0) + 1; c.carry = null; flagHome(F);
      GX.fx.sparks(V3(mine.home.x, mine.home.y + 2, mine.home.z), 60, TEAM_HEX[c.team], 8, 0.15, 3, 1.2);
      banner(`¡Punto para ${TEAM_N[c.team]}!`, 2.2, c.team === player.team ? 'rqb' : '', `${esc(dispName(c))} trajo la bandera · ${flag.score[0]} a ${flag.score[1]}`);
      if (c.isPlayer) { stats.outs++; ecoGain(40); }
    }
  }
  if (!matchOver && (flag.score[0] >= flag.win || flag.score[1] >= flag.win || flag.t <= 0)) {
    matchOver = true; endTimer = 2.5;
    const win = flag.score[0] === flag.score[1] ? -1 : flag.score[0] > flag.score[1] ? 0 : 1;
    result = { win, score: flag.score.slice() };
    banner(win < 0 ? '¡Empate!' : `¡Ganó el equipo ${TEAM_N[win]}!`, 3, win === player.team ? 'rqb' : '');
  }
}
function thinkBandera(b) {
  const ai = b.ai; grabNear(b);
  const mine = flag.f[b.team], theirs = flag.f[1 - b.team];
  const face = (t) => { b.yaw = Math.atan2(t.pos.x - b.pos.x, t.pos.z - b.pos.z); };
  if (b.carry) { goalTo(ai, mine.home.x, mine.home.z, mine.home.y, 'move', null, 3); ai.sprint = true; if (Math.random() < 0.06) botUse(b, 'turbo') || botUse(b, 'botas') || botUse(b, 'humo'); return; }
  /* si alguien lleva nuestra bandera, a buscarlo */
  const thief = mine.carrier;
  const thiefNear = thief && (b.flagRole === 'def' ? Math.hypot(thief.pos.x - mine.home.x, thief.pos.z - mine.home.z) < 30 : b.flagRole === 'mid' ? dist2(b, thief) < 12 : false);
  if (thiefNear) {
    goalTo(ai, thief.pos.x, thief.pos.z, thief.pos.y, 'move', null, 2); ai.sprint = true;
    if (dist2(b, thief) < TAG_R + 0.3) { face(thief); touchFlag(b); }
    else if (dist2(b, thief) < 18 && Math.random() < 0.08 && los(b, thief)) { b._gT = thief; face(thief); botUse(b, 'hielo') || botUse(b, 'vallas'); }
    return;
  }
  if (mine.dropped) { goalTo(ai, mine.pos.x, mine.pos.z, mine.pos.y, 'move', null, 3); ai.sprint = true; return; }
  if (b.flagRole === 'def') {
    const H = mine.home;
    let foe = null, fd = 22;
    for (const o of everyone) { if (!o.alive || !real(o) || o.team === b.team || o.capaT > 0) continue; const d = Math.hypot(o.pos.x - H.x, o.pos.z - H.z); if (d < fd) { fd = d; foe = o; } }
    if (foe) { goalTo(ai, foe.pos.x, foe.pos.z, foe.pos.y, 'move', null, 2); ai.sprint = true; if (dist2(b, foe) < TAG_R + 0.3) { face(foe); touchFlag(b); } return; }
    if (!ai.goal || ai.arrived || time > ai.goalExp) { goalTo(ai, H.x + rand(-7, 7), H.z + rand(-7, 7), H.y, 'move', null, 6); ai.sprint = false; }
    return;
  }
  if (b.flagRole === 'mid' && theirs.carrier && theirs.carrier !== b) {
    const C = theirs.carrier; let foe = null, fd = 12;
    for (const o of everyone) { if (!o.alive || !real(o) || o.team === b.team || o.carry) continue; const d = Math.hypot(o.pos.x - C.pos.x, o.pos.z - C.pos.z); if (d < fd) { fd = d; foe = o; } }
    if (foe) { goalTo(ai, foe.pos.x, foe.pos.z, foe.pos.y, 'move', null, 2); ai.sprint = true; if (dist2(b, foe) < TAG_R && b.tagCd <= 0) { face(foe); b.tagCd = 0.8; b.swingT = b.swingDur = 0.3; knock(foe, V3(foe.pos.x - b.pos.x, 0, foe.pos.z - b.pos.z).normalize(), 12, 3); } return; }
  }
  /* ataque: ir a buscar la bandera rival (o escoltar al compañero que la lleva) */
  const T = theirs.carrier && theirs.carrier !== b ? theirs.carrier.pos : theirs.pos;
  goalTo(ai, T.x + rand(-1.5, 1.5), T.z + rand(-1.5, 1.5), T.y, 'move', null, 3); ai.sprint = true;
}

/* ---------- Lluvia de Estrellas: juntá las estrellas que caen ---------- */
// Dos caras facetadas conservan el destello al girar de canto.
const STAR_G = (() => {
  const points = [], colors = [];
  const edge = (i, side) => {
    const a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.19 : 0.42;
    return [Math.cos(a) * r, Math.sin(a) * r, 0.04 * side];
  };
  for (let i = 0; i < 10; i++) {
    for (const side of [1, -1]) {
      points.push(0, 0, side * 0.15, ...edge(i, side), ...edge(i + side, side));
      colors.push(1, 0.95, 0.54, 1, 0.65, 0.1, 1, 0.65, 0.1);
    }
    points.push(...edge(i, 1), ...edge(i, -1), ...edge(i+1, 1), ...edge(i+1, 1), ...edge(i, -1), ...edge(i+1, -1));
    for (let k = 0; k < 6; k++) colors.push(0.64, 0.31, 0.03);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals(); return g;
})();
const STAR_M = [0xffad14, 0xff7814].map(emissive => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.58, emissive, emissiveIntensity: 0.72 }));
function starMesh(big) {
  const m = new THREE.Mesh(STAR_G, STAR_M[big ? 1 : 0]);
  m.scale.setScalar(big ? 2.4 : 1); return m;
}
function dropStar(x, z, big = false, fromSky = true) {
  const y = groundAt(x, z, 80);
  if (!isFinite(y) || y < WATER_Y) return null;
  const S = { x, z, y, cy: fromSky ? y + 60 : y + 0.9, big: big || !!V.big, val: big ? 10 : V.big ? 3 : 1, alive: true, mesh: starMesh(big || !!V.big), land: !fromSky, life: big ? 60 : 50 };
  S.mesh.position.set(x, S.cy, z); world.add(S.mesh); stars.list.push(S);
  return S;
}
function setupEstrellas() {
  stars = { t: 240, list: [], next: 0.5, bigT: 30, area: null };
  for (const c of everyone) { const P = pick(POIS.filter((q) => !q.island)); const q = randomLand(P.x, P.z, (P.r || 20) + 20); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); c.score = 0; }
  for (let i = 0; i < 160; i++) { const c = pick(everyone); dropStar(c.pos.x + rand(-40, 40), c.pos.z + rand(-40, 40), false, false); }
  placeSpecials();
  yaw = player.yaw; pitch = -0.15; camDist = 4.2; bigMap = false; $('mapbox').classList.remove('big');
  banner('Lluvia de Estrellas', 4, '', 'Juntá las estrellas que caen del cielo. Si te empujan, se te caen algunas');
  feed('Cada 30 s cae una Estrella Gigante que vale 10', true);
}
function shakeStars(t, by) {
  if (!t.score || t.escT > 0 || (t.starCd || 0) > time) return;
  const n = Math.max(1, Math.floor(t.score / 3)); t.score -= n; t.starCd = time + 2;
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = rand(1.5, 4); dropStar(t.pos.x + Math.cos(a) * r, t.pos.z + Math.sin(a) * r, false, false); }
  if (t.isPlayer) banner(`¡Se te cayeron ${n} estrellas!`, 1.2);
  if (by && by.isPlayer) stats.tags++;
}
function shoveStars(c) {
  if (c.tagCd > 0 || c.frozenT > 0) return false;
  c.swingT = c.swingDur = 0.3; c.tagCd = 0.7;
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  let best = null, bd = 2.8 + abilV(c, 'atrapar');
  for (const t of everyone) {
    if (t === c || !t.alive || !real(t) || t.escT > 0 || (!c.isPlayer && t.capaT > 0)) continue;
    const dx = t.pos.x - c.pos.x, dz = t.pos.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > bd || Math.abs(t.pos.y - c.pos.y) > 2 || ((dx * fx + dz * fz) / (d || 1) < 0.2 && d > 1.2)) continue;
    bd = d; best = t;
  }
  if (!best) return false;
  knock(best, V3(best.pos.x - c.pos.x, 0, best.pos.z - c.pos.z).normalize(), 13, 4);
  shakeStars(best, c);
  return true;
}
function updateEstrellas(dt) {
  stars.t -= dt; stars.next -= dt; stars.bigT -= dt;
  if (stars.next <= 0 && stars.t > 5) { stars.next = 0.35; const c = pick(everyone.filter((q) => q.alive && real(q))); if (c) dropStar(c.pos.x + rand(-45, 45), c.pos.z + rand(-45, 45)); }
  if (stars.bigT <= 0 && stars.t > 15) {
    stars.bigT = 30; const P = pick(POIS.filter((q) => !q.island)); const q = randomLand(P.x, P.z, 10);
    const S = dropStar(q.x, q.z, true); if (S) { banner('¡Cae una Estrella Gigante!', 2.2, 'rqb', `En ${P.n} · vale 10`); feed(`Estrella Gigante en <b>${esc(P.n)}</b>`, true, true); stars.bigS = S; }
  }
  for (let i = stars.list.length - 1; i >= 0; i--) {
    const S = stars.list[i];
    if (!S.land) { S.cy -= dt * 38; if (S.cy <= S.y + 0.9) { S.cy = S.y + 0.9; S.land = true; GX.fx.sparks(V3(S.x, S.y + 0.5, S.z), S.big ? 40 : 8, 0xfff2a6, S.big ? 6 : 2.5, 0.1, 2, 0.5); } else if (Math.random() < dt * 20) GX.fx.sparks(V3(S.x, S.cy + 0.6, S.z), 1, 0xfff2a6, 0.4, 0.12, 6, 0.4); }
    S.life -= dt;
    S.mesh.position.set(S.x, S.cy + (S.land ? Math.sin(time * 3 + i) * 0.15 : 0), S.z); S.mesh.rotation.y += dt * 2.5;
    if (S.land) {
      for (const c of everyone) {
        if (!c.alive || !real(c) || c.state === 'blimp') continue;
        const pr = (S.big ? 2.6 : 1.7) + (c.magT > 0 || c.vacT > 0 ? 8 : 0);
        if (Math.hypot(c.pos.x - S.x, c.pos.z - S.z) < pr && Math.abs(c.pos.y - S.y) < 3) {
          S.alive = false; c.score = (c.score || 0) + (S.val || 1);
          if (c.isPlayer) { ecoGain(S.val || 1); sfxCoin(S.big); if (S.val >= 10) banner('¡Estrella Gigante! +10', 1.6, 'rqb'); }
          else if (S.val >= 10) feed(`${dispName(c)} agarró la Estrella Gigante`);
          break;
        }
      }
    }
    if (!S.alive || S.life <= 0) { world.remove(S.mesh); stars.list.splice(i, 1); if (stars.bigS === S) stars.bigS = null; }
  }
  if (stars.t <= 0 && !matchOver) { matchOver = true; endTimer = 1.5; result = { place: placeOf(player) }; banner('¡Tiempo!', 2); }
}
function thinkEstrellas(b) {
  const ai = b.ai; grabNear(b);
  const big = stars.bigS && stars.bigS.alive ? stars.bigS : null;
  if (big && Math.hypot(big.x - b.pos.x, big.z - b.pos.z) < 160 * b.pers.greed) { goalTo(ai, big.x, big.z, big.y, 'move', null, 4); ai.sprint = true; if (Math.random() < 0.08) botUse(b, 'turbo') || botUse(b, 'patineta') || botUse(b, 'cohete'); return; }
  let best = null, bd = 70;
  for (const S of stars.list) { if (!S.alive) continue; const d = Math.hypot(S.x - b.pos.x, S.z - b.pos.z) + (S.land ? 0 : 12); if (d < bd) { bd = d; best = S; } }
  if (best) { goalTo(ai, best.x, best.z, best.y, 'move', null, 4); ai.sprint = bd > 8; }
  else if (!ai.goal || ai.arrived || time > ai.goalExp) { const P = pick(POIS.filter((q) => !q.island)); goalTo(ai, P.x, P.z, undefined, 'move', null, 20); }
  /* empujar al que tiene muchas estrellas */
  for (const o of everyone) { if (o === b || !o.alive || !real(o) || o.capaT > 0 || (o.score || 0) < 4) continue; if (dist2(b, o) < 2.6 && Math.random() < 0.35 * (0.4 + b.pers.tag)) { b.yaw = Math.atan2(o.pos.x - b.pos.x, o.pos.z - b.pos.z); shoveStars(b); break; } }
}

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
    obj = new THREE.Group();
    obj.position.set((minX + maxX) / 2, baseY + 2, (minZ + maxZ) / 2);
    obj.rotation.y = fx ? Math.PI / 2 : 0;
    const panel = new THREE.Mesh(PBOX, GX.buildMat(mi));
    panel.scale.set(G, 4, 0.32); panel.castShadow = panel.receiveShadow = true;
    obj.add(panel, GX.buildDetails(mi));
    s = { kind: 'box', minX, maxX, minZ, maxZ, minY: baseY, maxY: baseY + 4, baseY, res: null };
    world.add(obj); obj.updateMatrixWorld(true);
    addSolid(Object.assign(s, { piece: true, hp: M.hp, maxHp: M.hp, mi, key, obj }), [panel]);
  } else {
    const tcx = cx + fx, tcz = cz + fz;
    key = `r${tcx},${tcz},${lvl}`;
    if (pieces.has(key)) return false;
    obj = new THREE.Group(); obj.position.set(tcx * G + G / 2, baseY + 2, tcz * G + G / 2); obj.rotation.y = Math.atan2(fx, fz);
    const slab = new THREE.Mesh(PBOX, GX.buildMat(mi)); slab.scale.set(G, 0.25, G * Math.SQRT2); slab.rotation.x = -Math.PI / 4; slab.castShadow = slab.receiveShadow = true;
    const braces = GX.buildDetails(mi, true); braces.rotation.x = slab.rotation.x;
    obj.add(slab, braces); world.add(obj); obj.updateMatrixWorld(true);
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
  const SEC = ['tornado', 'ventisca', 'antigravedad', 'remolino', 'portal', 'bolafuego', 'bolafuego'];
  const items = mq ? [makeGadget(pick(['estrella', 'gigante', 'libros', 'lunar', 'alterarealidades', 'cartas', 'lanza', 'cartas', 'alterarealidades', 'lanza'])), makeGadget(pick(SEC)), gadgetOfRarity(4)] : [makeGadget(pick(SEC)), gadgetOfRarity(4)];
  items.forEach((it, i) => { const a = ch.rot + (i - (items.length - 1) / 2) * 0.8; const rr = ch.indoor ? 0.95 : 1.8; spawnLoot(it, ch.x + Math.sin(a) * rr, ch.z + Math.cos(a) * rr, ch.y); });
  burst(coinF, ch.x, ch.y, ch.z, mq ? 24 : 14, 1, ch.indoor ? 1.6 : 2.8);
  const p = V3(ch.x, ch.y + 0.7, ch.z), near = player ? Math.hypot(ch.x - player.pos.x, ch.z - player.pos.z) : 999;
  ch.burstT = 0;
  let prize = '';
  if (c.isPlayer) {
    stats.chests++; ecoGain(100);
    const pool = SHOP.EXCLUSIVE.filter((a) => (mq ? a.rar === 7 : a.rar === 6) && !SHOP.owns(a.id));
    const luck = Math.random() < SHOP.DROP[mq ? 7 : 6];
    if (pool.length && luck) { const av = pick(pool); SHOP.grant(av.id); stats.unlocked.push(av.id); prize = `¡¡Avatar exclusivo: ${av.name}!!`; rewardToast('skin', av.name, av.rar); }
    else prize = `Esta vez no salió avatar (${Math.round(SHOP.DROP[mq ? 7 : 6] * 100)}%)`;
    const pp = SHOP.PICKS.filter((k) => (mq ? k.rar === 7 : k.rar === 6) && !SHOP.wallet().picks.includes(k.id));
    if (pp.length && Math.random() < SHOP.DROP[mq ? 7 : 6]) { const k = pick(pp); SHOP.grantPick(k.id); prize += ` · ¡¡Pico exclusivo: ${k.name}!!`; stats.picksGot.push([k.name, k.rar]); rewardToast('pico', k.name, k.rar); }
    const bonus = mq ? 900 : 350;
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
  const fixed = secretSpots.filter((q) => q.fixed && Math.random() < 0.5), opt = secretSpots.filter((q) => !q.fixed).sort(() => Math.random() - 0.5);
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
  if (ch.open || ch.falling || ch.locked || c.alt) return;
  ch.open = true; ch.openT = 0;
  const T = CHEST_T[ch.tier];
  if (mode === 'cazacofres' && caza) cazaOpened(ch, c);
  if (ch.tier >= 5) { openSpecial(ch, c); return; }
  const lootTier = V.loot === 'rich' ? Math.min(4, ch.tier + 1) : ch.tier;
  const items = [randLootItem(ch.kind === 'supply' ? 'supply' : 'chest', lootTier)];
  if (V.loot === 'mitico' && MITICOS.length && Math.random() < 0.6) items.push(makeGadget(pick(MITICOS)));
  if (mode === 'cazacofres' && !c.isPlayer && Math.random() < 0.7) items.length = 0;
  if (Math.random() < T.extra && !(mode === 'cazacofres' && !c.isPlayer)) items.push(randLootItem('chest', lootTier));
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
  if (c.alt) return null;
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
function breakPaint(c) {
  const { o, d } = aimRay(), h = castRay(o, d, 12, c, false);
  if (!h || !h.solid || !h.solid.paint || h.point.distanceTo(c.pos) > 4.2) return false;
  c.swingT = c.swingDur = 0.32; impact(h.point, 'wood'); hitSolid(h.solid, 50);
  return true;
}
function harvest(c) {
  c.swingT = c.swingDur = 0.42;
  const { o, d } = aimRay();
  const hit = castRay(o, d, 3.9, c, false);
  if (!hit || !hit.solid) return;
  const s = hit.solid;
  const PK = (c.h && c.h.pick) || null, pw = PK ? PK.pow : 1;
  if (PK && PK.rar >= 4) { GX.fx.sparks(hit.point, 6 + PK.rar * 2, PK.a, 3 + PK.rar * 0.4, 0.1, 2, 0.5); if (PK.rar >= 6) GX.fx.ring(hit.point.clone(), 1.2 + (PK.rar - 5) * 0.5, PK.m, 0.35); if (c.isPlayer && PK.rar >= 5) camShake = Math.max(camShake, 0.12 + (PK.rar - 5) * 0.06); }
  if (s.piece) { impact(hit.point, surfaceKind(s)); hitSolid(s, 60 * pw); return; }
  if (!s.res) return;
  s.hp -= 60 * pw;
  const gain = Math.round(YIELD[s.res] * abilK(c, 'construir') * (1 + (PK ? PK.rar : 0) * 0.1));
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
    storm.mode = 'shrink'; storm.t = P.shrink / (V.storm || 1); storm.sx = storm.cx; storm.sz = storm.cz; storm.sr = storm.r; storm.dps = P.dps;
    if (player.alive) banner('¡La tormenta se está cerrando!', 2.5);
  } else if (storm.mode === 'shrink') {
    const k = 1 - Math.max(0, storm.t) / (P.shrink / (V.storm || 1));
    storm.cx = lerp(storm.sx, storm.nx, k); storm.cz = lerp(storm.sz, storm.nz, k); storm.r = lerp(storm.sr, storm.nr, k);
    if (storm.t <= 0) {
      storm.phase++;
      if (storm.phase < PHASES.length) {
        const Q = PHASES[storm.phase], a = rand(0, 6.28), d = rand(0, Math.max(0, storm.r - Q.nr) * 0.9);
        let nx = storm.cx + Math.cos(a) * d, nz = storm.cz + Math.sin(a) * d;
        const L = Math.hypot(nx, nz); if (L > 380) { nx *= 380 / L; nz *= 380 / L; }
        Object.assign(storm, { mode: 'wait', t: Q.wait / (V.storm || 1), nx, nz, nr: Q.nr, dps: Q.dps });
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
    const F = c.fly, rk = F.kind === 'cohete', jet = F.kind === 'jetpack' || rk, bal = F.kind === 'globos', lun = F.kind === 'lunar';
    F.t -= dt;
    /* cohete: sube fuerte los primeros 2 s y después vuela como un jetpack (Espacio para subir) */
    const target = lun ? (F.down ? -2.4 : clamp((F.y0 + 2.6 - c.pos.y) * 3, -3, 5)) : rk && F.dur - F.t < 2 ? 20 : bal ? 4.2 : c.flyUp ? (jet ? 9 : 7.5) : jet ? -4 : -1.4;
    c.vel.y = lerp(c.vel.y, target, Math.min(1, (lun ? 6 : c.flyUp ? 5 : 2.5) * dt));
    if (!bal && !lun && F.kind !== 'ventilador' && Math.random() < dt * (jet ? 30 : 12)) { const bx = c.pos.x - Math.sin(c.yaw) * 0.35, bz = c.pos.z - Math.cos(c.yaw) * 0.35; GX.fx.sparks(V3(bx, c.pos.y + 1.0, bz), 2, jet ? 0xff9a2a : 0x9ad8ff, 1.5, 0.12, jet ? -8 : -2, 0.35); }
    if (lun && F.down && c.onGround && F.t < 3.7) F.t = 0;
    if (F.t <= 0) { c.fly = null; c.glideAuto = !lun; }
  }
  else if (c.state === 'ground') c.vel.y -= GRAV * G_MUL * dt * (c.agT > 0 ? 0.32 : 1);
  else if (c.state === 'fall') c.vel.y = -34;
  else if (c.state === 'glide') c.vel.y = -7.5 * (1 - abilV(c, 'planeo'));
  c.pos.addScaledVector(c.vel, dt);
  if (c.kb.lengthSq() > 0.01) { c.pos.x += c.kb.x * dt; c.pos.z += c.kb.z * dt; c.kb.multiplyScalar(Math.exp(-3.2 * dt)); }
  const r = Math.hypot(c.pos.x, c.pos.z);
  const RB = WORLD / 2 - 14; if (r > RB) { c.pos.x *= RB / r; c.pos.z *= RB / r; }
  if (c.pos.y > 260) { c.pos.y = 260; c.vel.y = Math.min(0, c.vel.y); }
  collide(c);
  if (c.emote) { c.emote.age += dt; if (c.emote.age > c.emote.dur || !c.onGround || Math.hypot(c.vel.x, c.vel.z) > 1.4 || !c.alive) c.emote = null; }
  let g = groundHeight(c.pos.x, c.pos.z, c.pos.y); const rH = raftHit;
  if (c.hoverT > 0) g = Math.max(g, WATER_Y, mode === 'lava' && lava && lava.on ? lavaY + 0.2 : -1e9) + 0.85;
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
  gadgetTimers(c, dt);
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
  if (mode === 'br' && storm && c.alive && real(c) && !c.alt) {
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
  const bot = !c.isPlayer && !c.isClone;
  let sp = bot ? (sprint ? 9.4 : 6.3) : sprint ? 10.4 : 7;
  if (c.pers && bot) sp *= c.pers.speed;
  if (c.turboT > 0) sp *= bot ? 1.25 : 1.55;
  sp *= gadgetSpeed(c) * (c.abil && c.abil.k === 'velocidad' ? 1 + c.abil.v : 1);
  if (mode === 'esc' && c.role === 'seeker' && !bot) sp *= 1.06;
  if (c.chg) sp *= 0.85;
  if (c.carry) sp *= 1.12; /* el que lleva la bandera corre un poco más */
  if (bot) sp = Math.min(sp, 10.4); /* nunca más rápido que tu carrera */
  if (c.disg) sp = Math.min(sp, 2.6);
  if (c.inWater) sp *= 0.6;
  if (c.swimming) sp = (sprint ? 4.6 : 3.4) * abilK(c, 'nado');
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
    const sp = p.fly.kind === 'lunar' ? 2.5 : p.fly.kind === 'alas' ? (shift ? 24 : 15) : p.fly.kind === 'cohete' ? (shift ? 22 : 16) : p.fly.kind === 'ventilador' ? (shift ? 16 : 13) : 11;
    p.vel.x = lerp(p.vel.x, wx * sp, Math.min(1, 4 * dt)); p.vel.z = lerp(p.vel.z, wz * sp, Math.min(1, 4 * dt));
  } else {
    if (!doble && keys.Space && !p.onGround && p.vel.y < 1 && p.pos.y - groundHeight(p.pos.x, p.pos.z, p.pos.y) > 7) { p.state = 'glide'; p.h.glider.visible = true; p.kb.set(0, 0, 0); return; }
    const sp = speedOf(p, shift && mz > 0);
    p.vel.x = lerp(p.vel.x, wx * sp, Math.min(1, 16 * dt)); p.vel.z = lerp(p.vel.z, wz * sp, Math.min(1, 16 * dt));
    if (keys.Space && p.onGround && !p.swimming && !p.disg) { p.vel.y = jumpV(p); p.onGround = false; }
  }
  if (p.disg && wl > 0 && p.stillT === 0 && Math.random() < dt * 2) GX.fx.puff(V3(p.pos.x, p.pos.y + 0.2, p.pos.z), 0xd8d0c0, 0.6, 0.5, 0.2, 0.3);
  p.stepT -= dt * Math.hypot(p.vel.x, p.vel.z);
  if (p.onGround && p.stepT <= 0) { p.stepT = 3.2; if (Math.hypot(p.vel.x, p.vel.z) > 9) { const w = splatAt(p.pos.x, p.pos.z); if (w[1] + w[2] > 0.4) GX.fx.puff(V3(p.pos.x, p.pos.y + 0.15, p.pos.z), w[2] > w[1] ? 0xdccaa0 : 0xa8916e, 0.9, 0.7, 0.25, 0.35); } }
  if (doble) { if (mouseEdge && doble.items) { const it = held(p); if (it && it.kind === 'g') useGadget(p, p.sel); } mouseEdge = false; return; }
  if (p.paintT > 0) mouseEdge = false;
  else if (mouseEdge) {
    mouseEdge = false;
    const it = held(p);
    if (it && it.kind === 'g') useGadget(p, p.sel);
    else if (p.sel === -1 && !MODES[mode].build && breakPaint(p)) { /* rompió una pared pintada */ }
    else if (mode === 'esc' && p.role === 'hider' && p.sel === -1) handDisguise(p);
    else if (ENG[mode] && ENG[mode].click) ENG[mode].click(p);
    else if (mode === 'corona') shove(p);
    else if (mode === 'congelados') { /* se mantiene apretado: lo maneja updateCongelados */ }
    else if (mode === 'papa') passPotato(p);
    else if (mode === 'bandera') touchFlag(p);
    else if (mode === 'estrellas') shoveStars(p);
    else if (!tryTag(p) && MODES[mode].build && !p.swimming) harvest(p);
  } else if (mouseDown && held(p) && held(p).type === 'cartas' && p.useCd <= 0) useGadget(p, p.sel);
  else if (mouseDown && p.sel === -1 && ENG[mode] && ENG[mode].hold) ENG[mode].hold(p);
  else if (mouseDown && p.sel === -1 && MODES[mode].build && p.swingT <= 0 && !p.swimming && !tagTarget(p)) harvest(p);
  ecoE = Math.min(100, ecoE + dt * 0.5);
}
function onKey(code) {
  if (doble) {
    if (!matchOver && code === 'KeyE') mountEco();
    if (!matchOver && (code === 'KeyG' || code === 'KeyR')) resetDoble(false);
    if (doble.items && code.startsWith('Digit')) { const n = +code.slice(5); if (n >= 1 && n <= 5 && player.inv[n - 1]) selectSlot(player, n - 1); }
    return;
  }
  const p = player; if (!p) return;
  if (code === 'Space' && p.state === 'blimp' && blimp && blimp.active) { jumpOut(p); return; }
  if (code === 'KeyM') { bigMap = !bigMap; $('mapbox').classList.toggle('big', bigMap); return; }
  if (!p.alive) { if (code === 'Space' || code === 'KeyE') spectateNext(); return; }
  if (code.startsWith('Digit')) { const n = +code.slice(5); if (n >= 1 && n <= 5 && p.inv[n - 1]) selectSlot(p, n - 1); }
  else if (code === 'KeyF') { selectSlot(p, -1); if (mode === 'esc' && p.role === 'hider' && !p.disg) banner('Manos: tocá un objeto (clic) y te convertís en él', 1.8, '', 'Muebles, plantas, árboles, autos, bancos, contenedores…'); }
  else if (code === 'KeyR' && p.disg && p.handDisg) { endDisguise(p); banner('Volviste a ser vos', 1); }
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
const ECO_HINT = {
  br: 'juntá luz y abrí cofres',
  esc: 'encontrá jugadores o abrí cofres',
  carrera: 'pasá aros',
  tesoro: 'juntá monedas y pistas',
  lava: 'abrí cofres y usá objetos',
  corona: 'quedate en los círculos dorados',
  congelados: 'congelá rivales o salvá compañeros',
  papa: 'juntá monedas y usá objetos',
  bandera: 'recuperá tu bandera o anotá un punto',
  estrellas: 'juntá estrellas',
};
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
  if (ai.chase && (!ai.chase.alive || !canTag(b, ai.chase) || time > ai.chaseUntil || dist2(b, ai.chase) > 30 || ai.chase.capaT > 0)) ai.chase = null;
  if (!ai.chase && b.luz > 25 && Math.random() < P.tag * 0.35) {
    let best = null, bd = 15;
    for (const o of everyone) { if (!canTag(b, o) || o.capaT > 0 || inSmoke(o)) continue; const d = dist2(b, o); if (d < bd && Math.abs(o.pos.y - b.pos.y) < 4) { bd = d; best = o; } }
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
      const ch = b.inv.filter(Boolean).length < 4 ? claimChest(b, 90, inZone) : null;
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
  if (!!s.alt !== !!t.alt) return false;
  let R = 18;
  if (t.capaT > 0) return false; /* con la capa no te ven ni saben que estás */
  if (inSmoke(t)) R = 2.5;
  else if (t.disg && t.stillT > 0.5) R = 2.2;
  else if (inBush(t)) R = t.stillT > 0.6 ? 3.4 : 8;
  if (t.state === 'glide' || t.fly) R = 45;
  if (t.smallT > 0) R *= 0.45;
  if (t.chamT > 0 && t.stillT > 0.4) R = Math.min(R, 3);
  if (s.lightT > 0 && d < 26) R = Math.max(R, 26); /* linterna mágica */
  if (t.abil && t.abil.k === 'sigilo') R *= 1 - t.abil.v;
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
  if (ai.chase && ai.chase.capaT > 0) { ai.chase = null; ai.seenPos = null; ai.goal = null; }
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
    for (const t of everyone) { if (!t.alive || t.role !== 'hider' || t.isClone || t.capaT > 0) continue; const d = dist2(b, t); if (d < nd) { nd = d; n = t; } }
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
  if (chestDetour(b)) return;
  if (mode === 'br') thinkBR(b);
  else if (mode === 'esc') { if (b.role === 'seeker') thinkSeeker(b); else thinkHider(b); }
  else if (mode === 'carrera') thinkRace(b);
  else if (mode === 'tesoro') thinkTreasure(b);
  else if (mode === 'lava') thinkLava(b);
  else if (mode === 'corona') thinkCorona(b);
  else if (mode === 'congelados') thinkCongelados(b);
  else if (mode === 'papa') thinkPapa(b);
  else if (mode === 'bandera') thinkBandera(b);
  else if (mode === 'estrellas') thinkEstrellas(b);
  else if (ENG[mode]) ENG[mode].think(b);
}
/* grilla de gente (3 m) para que los bots se repartan */
const crowd = new Map(), SEP = [0, 0];
function buildCrowdGrid() {
  crowd.clear();
  for (const c of everyone) { if (!c.alive || c.state !== 'ground') continue; const k = gkey(Math.floor(c.pos.x / 3), Math.floor(c.pos.z / 3)); let a = crowd.get(k); if (!a) crowd.set(k, (a = [])); a.push(c); }
}
function separation(b) {
  let sx = 0, sz = 0; const i0 = Math.floor(b.pos.x / 3), j0 = Math.floor(b.pos.z / 3);
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
    const a = crowd.get(gkey(i, j)); if (!a) continue;
    for (const o of a) { if (o === b) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, d2 = dx * dx + dz * dz; if (d2 > 5.76 || d2 < 1e-6 || Math.abs(o.pos.y - b.pos.y) > 2) continue; const d = Math.sqrt(d2), k = (2.4 - d) / (2.4 * d); sx += dx * k; sz += dz * k; }
  }
  SEP[0] = sx; SEP[1] = sz; return SEP;
}
/* en los modos de puntos, si pasan cerca de un cofre se desvían a abrirlo */
const DETOUR_MODES = new Set(['corona', 'estrellas', 'tesoro', 'congelados', 'bandera', 'papa']);
function chestDetour(b) {
  const ai = b.ai;
  if (!DETOUR_MODES.has(mode) || !b.alive || b.iced || b.hot || b.carry || b.state !== 'ground') { ai.detour = null; return false; }
  if (ai.detour) {
    const ch = ai.detour;
    if (ch.open || time > ai.detourT) { ai.detour = null; ai.goal = null; return false; }
    grabNear(b); ai.sprint = true;
    if (!ai.goal || ai.goalRef !== ch) goalTo(ai, ch.x, ch.z, ch.y, 'chest', ch, 6);
    return true;
  }
  if (b.inv.filter(Boolean).length >= 4 || Math.random() > 0.18) return false;
  const ch = claimChest(b, 20);
  if (!ch || Math.abs(ch.y - b.pos.y) > 4) return false;
  ai.detour = ch; ai.detourT = time + 7; ai.chase = null; goalTo(ai, ch.x, ch.z, ch.y, 'chest', ch, 7);
  return true;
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
  if (b.blindT > 0) { if (Math.random() < dt * 2) b.yaw += rand(-1.5, 1.5); const sp = speedOf(b, false) * 0.35; b.vel.x = Math.sin(b.yaw) * sp; b.vel.z = Math.cos(b.yaw) * sp; ai.chase = null; return; }
  ai.think -= dt;
  if (ai.think <= 0) { ai.think = rand(0.22, 0.34); think(b); botGadgets(b); botTools(b); }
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
    if (C && MODES[mode].tag && dg < TAG_R + abilV(b, 'atrapar') && b.tagCd <= 0) { b.yaw = Math.atan2(gx - b.pos.x, gz - b.pos.z); tryTag(b); }
  }
  ai.stuckT += dt;
  if (ai.stuckT > 0.8) {
    const moved = Math.hypot(b.pos.x - ai.lx, b.pos.z - ai.lz);
    if (moved < 1 && Math.hypot(wx, wz) > 0.4 && !ai.climb) { b.wantJump = true; ai.stuckCount++; ai.dodge = Math.min(2.6, 0.8 + 0.45 * (ai.stuckCount - 1)); if (ai.stuckCount < 2 || !ai.dodgeDir) ai.dodgeDir = Math.random() < 0.5 ? 1 : -1; else if (ai.stuckCount === 4) ai.dodgeDir = -ai.dodgeDir; if (ai.stuckCount > 5) { ai.goalExp = 0; ai.stuckCount = 0; if (ai.spot && ai.goalType !== 'high') { if (ai.spot.taker === b) ai.spot.taker = null; ai.spot = null; } } }
    else ai.stuckCount = 0;
    ai.lx = b.pos.x; ai.lz = b.pos.z; ai.stuckT = 0;
  }
  if (ai.dodge > 0) { ai.dodge -= dt; const t = wx; wx = -wz * ai.dodgeDir; wz = t * ai.dodgeDir; }
  /* no caminar todos pegados: se abren un poco de los que tienen al lado */
  if ((wx || wz) && !C && !b.isClone) { const S = separation(b); wx += S[0] * 0.9; wz += S[1] * 0.9; }
  const wl = Math.hypot(wx, wz);
  let sp = speedOf(b, sprint);
  if (b.fly) { b.flyUp = ai.flyUp; sp = b.fly.kind === 'lunar' ? 2.5 : b.fly.kind === 'alas' ? 15 : b.fly.kind === 'cohete' ? 16 : b.fly.kind === 'ventilador' ? 13 : 11; }
  if (wl > 0.01) { const k = Math.min(1, wl); b.vel.x = (wx / wl) * sp * k; b.vel.z = (wz / wl) * sp * k; } else { b.vel.x = 0; b.vel.z = 0; }
  if (b.wantJump && b.onGround && !b.disg) b.vel.y = jumpV(b);
  b.wantJump = false;
}


/* ---------- animación ---------- */
function animChar(c, dt) {
  const H = c.h;
  H.root.position.copy(c.pos); H.root.rotation.y = c.yaw + (c.spinT > 0 ? (1 - c.spinT / 0.5) * Math.PI * 2 : 0);
  if (c.alive && c.state !== 'blimp') { const hide = !!(player && c !== player && c.alt && !player.alt); if (hide !== !!c.altHidden) { c.altHidden = hide; H.root.visible = !hide; } }
  GX.setAltGhost(H, !!(player && player.alt && c !== player && !c.alt && c.alive));
  if (c.label) c.label.visible = !(mode === 'esc' && player && player.role === 'hider' && c !== player); /* los escondidos no ven el cartel BUSCA */
  gadgetVisuals(c, dt);
  const sp = Math.hypot(c.vel.x, c.vel.z);
  if (c.onGround && sp > 0.5) c.phase += dt * sp * 1.25;
  if (c.disg && H.prop && c.propRy !== undefined) H.prop.rotation.y = c.propRy - H.root.rotation.y;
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
  if (c.recoilT > 0) c.recoilT = Math.max(0, c.recoilT - dt * 6);
  GX.poseHumanoid(H, {
    bot: !c.isPlayer && !c.isClone,
    dt: c.iceT > 0 ? 0 : dt, near, dist: camD, swim: !!c.swimming, phase: c.phase, speed: c.onGround ? sp : c.fly ? 0 : 0, t: time + c.id, idle: sp < 0.5, state: c.state, dead: 0,
    balloons: c.balG?.visible, hover: c.hovG?.visible, umbrella: c.umbG?.visible ? c.umbG.position : null,
    armed: false, aim: c.isPlayer ? pitch * 0.3 : 0, reload: 0, recoil: c.recoilT || 0, using: false, tool: true,
    swing: c.swingT > 0 ? Math.sin((1 - c.swingT / (c.swingDur || 0.42)) * Math.PI) : 0, emote: c.emote,
    air: c.state === 'ground' && !c.onGround && !c.fly && !c.swimming && c.alive && c.frozenT <= 0, vy: c.vel.y, fwd: sp,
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
  if (doble) { dist = 5.4; sh = 0; up = 0.8; }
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
  if (doble) {
    cy = Math.max(cy, ROOM_Y + 0.5);
    if (!doble.course) {
      const gateZ = doble.mission.gate[1];
      if (p.pos.z > gateZ) cz = Math.max(cz, gateZ + 0.35);
    }
  }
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
  else if (mode === 'tesoro' || mode === 'corona' || mode === 'congelados' || mode === 'estrellas' || mode === 'bandera') list.sort((a, b) => (b.score || 0) - (a.score || 0));
  else if (mode === 'esc') list.sort((a, b) => b.score - a.score);
  else if (ENG[mode]) list.sort((a, b) => (b.score || 0) - (a.score || 0));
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
  if (doble) v = doubleHint();
  else if (mode === 'br') v = `luz|${Math.ceil(p.luz)}`;
  else if (mode === 'esc') v = `rol|${p.role}`;
  else if (mode === 'lava') v = `lava|${p.alive ? Math.max(0, p.pos.y - lavaY).toFixed(0) : '-'}`;
  else if (mode === 'tesoro') v = `oro|${p.score}`;
  else if (mode === 'corona') v = `cor|${p.score}|${p.inZone ? 1 : 0}`;
  else if (mode === 'congelados') v = `cg|${p.team}|${p.iced ? Math.ceil(p.iceLeft) : 0}|${p.score}|${p.snowShield || 0}`;
  else if (mode === 'papa') v = `pp|${p.hot ? 1 : 0}`;
  else if (mode === 'bandera') v = `bd|${p.team}|${p.carry ? 1 : 0}`;
  else if (mode === 'estrellas') v = `st|${p.score}`;
  else if (ENG[mode]) v = `${mode}|${ENG[mode].vkey(p)}`;
  else v = `aro|${p.ring}|${race ? race.rings.length : 0}|${p.finishT ? 1 : 0}`;
  if (v !== lastVitals) {
    lastVitals = v;
    const el = $('vitals');
    if (doble) el.innerHTML = `<div class="vlab">${esc((doble.course?.name ?? doble.mission.name).toUpperCase())}</div><div class="vsub">${esc(doubleHint())}</div>`;
    else if (mode === 'br') el.innerHTML = `<div class="vlab">LUZ</div><div class="vrow"><b>${Math.max(0, Math.ceil(p.luz))}</b><div class="vbar lz"><i style="width:${clamp(p.luz, 0, LUZ_CAP) / LUZ_CAP * 100}%"></i><span class="cap" style="left:${MAX_LUZ / LUZ_CAP * 100}%"></span></div></div>`;
    else if (mode === 'esc') el.innerHTML = `<div class="role ${p.role}">${p.role === 'seeker' ? 'BUSCADOR' : 'ESCONDIDO'}</div><div class="vsub">${p.role === 'seeker' ? 'Tocá a los escondidos con clic · los silbidos se ven en el mapa' : 'Que no te encuentren · <kbd>H</kbd> silbar (+15 monedas)'}</div>`;
    else if (mode === 'lava') el.innerHTML = `<div class="vlab">ALTURA SOBRE LA LAVA</div><div class="big">${p.alive ? Math.max(0, p.pos.y - lavaY).toFixed(0) + ' m' : '—'}</div>`;
    else if (mode === 'tesoro') el.innerHTML = `<div class="vlab">TUS MONEDAS</div><div class="big gold">${p.score}</div>`;
    else if (mode === 'corona') el.innerHTML = `<div class="vlab">PUNTOS DE CORONA</div><div class="big gold">${p.score}</div><div class="vsub">${p.inZone ? '👑 ¡Estás adentro! Sumás 1 por segundo' : (corona.n > 1 ? `Andá a un círculo dorado (hay ${corona.n})` : 'Andá al círculo dorado de la cima')}</div>`;
    else if (mode === 'papa') el.innerHTML = p.hot ? '<div class="role seeker">🔥 ¡TENÉS LA PAPA!</div><div class="vsub">Tocá a alguien con clic para pasársela</div>' : '<div class="role hider">SIN PAPA</div><div class="vsub">Alejate de los que tienen la papa</div>';
    else if (mode === 'bandera') el.innerHTML = `<div class="role" style="background:${TEAM_CSS[p.team]}">${TEAM_SYMBOL[p.team]} EQUIPO ${TEAM_N[p.team].toUpperCase()}</div><div class="vsub">${p.carry ? '🚩 ¡Llevás la bandera! Volvé a tu base' : 'Traé la bandera rival a tu base · clic: tocar'}</div>`;
    else if (mode === 'estrellas') el.innerHTML = `<div class="vlab">TUS ESTRELLAS</div><div class="big gold">★ ${p.score || 0}</div>`;
    else if (ENG[mode]) el.innerHTML = ENG[mode].vit(p);
    else if (mode === 'congelados') el.innerHTML = `<div class="role" style="background:${TEAM_CSS[p.team]}">${TEAM_SYMBOL[p.team]} EQUIPO ${TEAM_N[p.team].toUpperCase()}</div><div class="vsub">${p.iced ? `🧊 Congelado · ${Math.ceil(p.iceLeft)} s` : `Clic 2 s: nieve · der. o E: calor · congelaste ${p.score}`}${p.snowShield > 0 ? ` · 🛡 ${p.snowShield}` : ''}</div>`;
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
  if (p.turboT > 0) act.push(['Turbo', p.turboT]); if (p.capaT > 0) act.push(['Capa', p.capaT]); if (p.agT > 0) act.push(['Antigravedad', p.agT]); if (p.vacT > 0) act.push(['Aspiradora', p.vacT]); if (p.chamT > 0) act.push(['Camaleón', p.chamT]); if (p.pogoT > 0) act.push(['Pogo', p.pogoT]); if (p.lightT > 0) act.push(['Linterna', p.lightT]); if (p.bigT > 0) act.push(['Gigante', p.bigT]); if (p.starT > 0) act.push(['Estrella', p.starT]); if (p.escT > 0) act.push(['Burbuja', p.escT]);
  if (p.iceT > 0) act.push(['Congelado', p.iceT]); if (p.magT > 0) act.push(['Imán', p.magT]); if (p.umbT > 0) act.push(['Paraguas', p.umbT]); if (p.smallT > 0) act.push(['Chiquito', p.smallT]); if (p.bootT > 0) act.push(['Botas', p.bootT]); if (p.hoverT > 0) act.push(['Patineta', p.hoverT]); if (p.compT > 0) act.push(['Brújula', p.compT]); if (p.slowT > 0) act.push(['Cámara lenta', p.slowT + 0.1]); if (p.honeyT > 0) act.push(['Miel', p.honeyT + 0.1]);
  if (p.offT > 0) act.push(['Apagado', p.offT]); if (p.netT > 0) act.push(['Atrapado en la red', p.netT]); if (p.blindT > 0) act.push(['Encandilado', p.blindT]); if (p.paintT > 0) act.push(['Pincel', p.paintT]); if (p.alt) act.push(['Universo paralelo', p.altT]);
  if (p.radarT > 0) act.push(['Radar', p.radarT]); if (p.fly) act.push([GADGETS[p.fly.kind].s, p.fly.t]); if (p.protT > 0 && mode === 'br') act.push(['Protegido', p.protT]);
  const prog = $('prog');
  if (act.length && p.alive) { prog.style.display = 'block'; $('progTxt').textContent = act.map((a) => `${a[0]} ${Math.ceil(a[1])}s`).join(' · '); const a0 = act[0]; const dur = a0[0] === 'Turbo' ? 6 : a0[0] === 'Capa' ? 10 : a0[0] === 'Burbuja' ? GADGETS.escudo.dur : a0[0] === 'Radar' ? 8 : a0[0] === 'Protegido' ? 3 : a0[0] === 'Apagado' ? 5 : a0[0] === 'Atrapado en la red' || a0[0] === 'Encandilado' ? 3 : a0[0] === 'Pincel' ? 10 : a0[0] === 'Universo paralelo' ? 60 : p.fly ? p.fly.dur : 6; $('progBar').style.width = clamp(a0[1] / dur, 0, 1) * 100 + '%'; }
  else prog.style.display = 'none';
  /* venda del buscador mientras cuenta */
  const blind = seekerBlind(p);
  $('blind').hidden = !blind;
  if (blind) $('blindT').textContent = Math.ceil(hs.t);
  hudT -= dt;
  if (hudT <= 0) {
    hudT = 0.15;
    let a = '', b2 = '', line = '';
    if (doble) {
      const record = doble.phase === 'record';
      a = doble.phase === 'won' ? '¡Listo!' : `${doble.stage}/2 · ${record ? 'Grabación' : 'En equipo'}`;
      b2 = doble.crossing ? '✓' : doubleClock() + ' s';
      if (doble.course?.kind === 'sync') line = `Pares ${record ? doble.recordPair : doble.synced} / ${doble.course.pairs.length}`;
      else if (record && doble.pressed) line = `Placa · ${doble.held.toFixed(1)} / ${doble.course?.hold ?? gateRecordHold(doble.mission)} s`;
      else if (!record && doble.mission.runnerRelaySeconds && doble.relayLeft > 0) line = `Contacto azul · ${doble.relayLeft.toFixed(1)} s`;
      else line = TOUCH ? 'Reiniciar para grabar de nuevo' : 'G · Volver a grabar';
    }
    else if (mode === 'br') { a = `Vivos ${aliveCount()}`; b2 = `Robos ${stats.tags}`; line = storm.mode === 'wait' ? `La tormenta se cierra en ${fmtTime(storm.t)}` : storm.mode === 'shrink' ? `La tormenta avanza · ${fmtTime(storm.t)}` : 'Último círculo'; }
    else if (mode === 'esc') { const hid = everyone.filter((c) => c.alive && real(c) && c.role === 'hider').length; a = `Escondidos ${hid}`; b2 = `Buscan ${everyone.filter((c) => real(c) && c.role === 'seeker').length}`; line = hs.phase === 'hide' ? `Los buscadores salen en ${fmtTime(hs.t)}` : `Tiempo para encontrar · ${fmtTime(hs.t)}`; }
    else if (mode === 'carrera') { a = race.phase === 'count' ? 'Largada' : `Puesto ${placeOf(p)}º`; b2 = `${race.finished} llegaron`; line = race.phase === 'count' ? `Largamos en ${Math.ceil(race.t)}` : `Tiempo ${fmtTime(time - race.t0)} · límite ${fmtTime(race.limit - (time - race.t0))}`; }
    else if (mode === 'corona') { a = `Puesto ${placeOf(p)}º`; b2 = `${p.score} pts`; line = corona.fixedZ ? `Quedan ${fmtTime(corona.t)} · el círculo de la cima no se mueve` : `Quedan ${fmtTime(corona.t)} · los círculos se mudan en ${Math.max(0, Math.ceil(corona.move))} s`; }
    else if (mode === 'papa') { a = `Vivos ${aliveCount()}`; b2 = `Ronda ${papa.round}`; line = `La papa se quema en ${Math.max(0, Math.ceil(papa.t))} s`; }
    else if (mode === 'bandera') {
      a = `Rojo ${flag.score[0]}`;
      b2 = `Azul ${flag.score[1]}`;
      const own = flag.f[p.team], rival = flag.f[1 - p.team];
      const ownStatus = own.carrier ? '¡Se llevan tu bandera!' : own.dropped ? 'Tu bandera está suelta' : 'Tu bandera está en base';
      const rivalStatus = rival.carrier?.isPlayer ? 'Llevás la bandera rival' : rival.carrier ? `${rival.carrier.name} lleva la bandera rival` : rival.dropped ? 'La bandera rival está suelta' : 'La bandera rival está en base';
      line = `Quedan ${fmtTime(flag.t)} · primero a ${flag.win} · ${ownStatus} · ${rivalStatus}`;
    }
    else if (mode === 'estrellas') { a = `Puesto ${placeOf(p)}º`; b2 = `${p.score || 0} ★`; line = `Quedan ${fmtTime(stars.t)} · Estrella Gigante en ${Math.max(0, Math.ceil(stars.bigT))} s`; }
    else if (mode === 'congelados') { a = `Rojo ${cong.left[0]}`; b2 = `Azul ${cong.left[1]}`; line = `Quedan ${fmtTime(cong.t)} · puntos: rojos ${cong.pts[0]} / azules ${cong.pts[1]} · congelados: ${50 - cong.left[0]} / ${50 - cong.left[1]}`; }
    else if (ENG[mode]) [a, b2, line] = ENG[mode].hud(p);
    else if (mode === 'tesoro') { a = `Puesto ${placeOf(p)}º`; b2 = `${p.score} monedas`; line = `Quedan ${fmtTime(tesoro.t)}${tesoro.gran && tesoro.gran.alive ? ' · ¡Gran Tesoro en el mapa!' : ` · Gran Tesoro en ${fmtTime(tesoro.next)}`}`; }
    else { a = `Vivos ${aliveCount()}`; b2 = `Lava ${Math.max(0, lavaY).toFixed(0)} m`; line = lava.phase === 'count' ? `La lava empieza a subir en ${fmtTime(lava.t)}` : lava.phase === 'rise' ? `La lava no para de subir · quedan ${aliveCount()}` : `La lava sube · ${fmtTime(lava.t)} para el final`; }
    $('alive').textContent = a; $('kills').textContent = b2; $('stormTxt').textContent = line;
    $('stormTxt').className = mode === 'br' ? '' : mode === 'lava' ? 'lv' : mode === 'esc' ? 'es' : 'ot';
    if (mode === 'carrera' || mode === 'tesoro' || mode === 'esc' || mode === 'corona' || mode === 'congelados' || mode === 'estrellas' || (ENG[mode] && ENG[mode].board)) {
      const st = standings().slice(0, 5);
      const html = st.map((c, i) => `<div class="${c.isPlayer ? 'me' : ''}"><b>${i + 1}</b><span>${esc(c.isPlayer ? 'Vos' : c.name)}</span><i>${mode === 'carrera' ? (c.finishT ? fmtTime(c.finishT) : c.ring + ' aros') : mode === 'esc' ? c.score + ' atrap.' : ENG[mode] && ENG[mode].bval ? ENG[mode].bval(c) : c.score}</i></div>`).join('') + (st.includes(p) ? '' : `<div class="me"><b>${placeOf(p)}</b><span>Vos</span><i>${mode === 'carrera' ? p.ring + ' aros' : p.score}</i></div>`);
      if (html !== lastBoard) { $('board').innerHTML = `<div class="bt">${mode === 'esc' ? 'Mejores buscadores' : mode === 'congelados' ? 'Más congelados' : 'Posiciones'}</div>` + html; lastBoard = html; }
      $('board').hidden = mode === 'esc' && !everyone.some((c) => c.score > 0);
    } else $('board').hidden = true;
    if (!doble) { drawMap(); renderSlotsEco(); updateStepHUD(); }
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
  if (player && player.compT > 0 && player.compTgt) { const T = player.compTgt; x.beginPath(); x.moveTo(w2m(player.pos.x), w2m(player.pos.z)); x.lineTo(w2m(T.x), w2m(T.z)); x.strokeStyle = '#ffd23f'; x.lineWidth = 2.5; x.setLineDash([5, 4]); x.stroke(); x.setLineDash([]); x.beginPath(); x.arc(w2m(T.x), w2m(T.z), 5, 0, Math.PI * 2); x.fillStyle = '#ffd23f'; x.fill(); }
  if (mode === 'tesoro' && tesoro && tesoro.hints && !tesoro.dug && player) { const h = tesoro.hints[Math.min(3, player.clue || 0)]; x.setLineDash([6, 5]); x.beginPath(); x.arc(w2m(h.x), w2m(h.z), Math.max(6, h.r * MW / WORLD), 0, Math.PI * 2); x.strokeStyle = '#ffd23f'; x.lineWidth = 3; x.stroke(); x.setLineDash([]); }
  if (mode === 'tesoro' && tesoro && tesoro.gran && tesoro.gran.alive) { const r = 9 + Math.sin(time * 6) * 2; dot(x, tesoro.gran.x, tesoro.gran.z, r, '#ffd23f', '#fff'); }
  for (const P of gprops) if (P.type === 'bookgiant' && !P.done) dot(x, P.x, P.z, 5, '#ff5cf0', '#000');
  if (mode === 'corona' && corona && corona.zones) { x.save(); x.strokeStyle = '#ffd23f'; x.lineWidth = 3; x.fillStyle = 'rgba(255,210,63,.25)'; for (const Z of corona.zones) { x.beginPath(); x.arc(w2m(Z.x), w2m(Z.z), Math.max(7, corona.R * MW / WORLD), 0, 6.283); x.fill(); x.stroke(); } x.restore(); }
  if (mode === 'bandera' && flag) for (const F of flag.f) { dot(x, F.home.x, F.home.z, 6, TEAM_CSS[F.team], '#fff'); if (F.carrier || F.dropped) dot(x, F.pos.x, F.pos.z, 8 + Math.sin(time * 8) * 2, TEAM_CSS[F.team], '#ffd23f'); }
  if (mode === 'estrellas' && stars && stars.bigS && stars.bigS.alive) dot(x, stars.bigS.x, stars.bigS.z, 9 + Math.sin(time * 6) * 2, '#ffd23f', '#fff');
  if (ENG[mode] && ENG[mode].map && state === 'playing') ENG[mode].map(x);
  if (mode === 'papa' && papa) for (const c of everyone) if (c.hot && c.alive && !c.isPlayer) dot(x, c.pos.x, c.pos.z, 4, '#ff7a20', '#ff7a20');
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
const RAFT_RING = (() => { const g = new THREE.RingGeometry(0.88, 1.22, 30); g.rotateX(-Math.PI / 2); return g; })();
const MARK_G = (() => { const g = new THREE.RingGeometry(1.6, 2.1, 32); g.rotateX(-Math.PI / 2); return g; })();
const BALLOON_C = [0xe84a3a, 0x3a8ae8, 0xf2c23a, 0x4ac86a, 0xc84ab8, 0xff8a3a];
// Una sola malla compartida para las vetas incandescentes de cada balsa.
const RAFT_CRACKS = (() => {
  const vertices = [];
  for (let j = 0; j < 6; j++) {
    const a = j * Math.PI / 3 + 0.23 * Math.sin(j * 9), c = Math.cos(a), s = Math.sin(a);
    let prev;
    for (let i = 0; i <= 8; i++) {
      const d = i * (0.086 + 0.014 * Math.cos(j)), bend = Math.sin(i * 8.6 + j) * 0.05;
      const w = (i === 0 || i === 8) ? 0 : 0.008 + 0.005 * Math.cos(i * 4 + j);
      const point = offset => [c * d - s * (bend + offset), 0.382, s * d + c * (bend + offset)];
      const pair = [point(-w), point(w)];
      if (prev) vertices.push(...prev[0], ...prev[1], ...pair[0], ...prev[1], ...pair[1], ...pair[0]);
      prev = pair;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return g;
})();
function raftGeo(r) {
  const g = new THREE.CylinderGeometry(r, r * 0.8, 0.7, 24, 2);
  const { position: p, uv, normal } = g.attributes, sd = rand(0, 100);
  const col = new Float32Array(p.count * 3), tint = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x);
    const ridge = Math.sin(a * 3 + sd) * 0.07 + Math.sin(a * 5 + sd * 2) * 0.05 + Math.sin(a * 11 + sd) * 0.04;
    const k = 1 + ridge + (Math.abs(y) < 0.1 ? 0.12 : 0);
    p.setXYZ(i, x * k, y + (x || z ? Math.sin(a * 4 + sd) * 0.03 : 0), z * k);
    if (Math.abs(normal.getY(i)) > 0.8) uv.setXY(i, x * 0.41 + sd, z * 0.41);
    else uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 0.42);
    tint.setHex(y > 0 ? 0xb8aaa1 : 0x675047).multiplyScalar(0.92 + ridge);
    tint.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals(); return g;
}
function makeRaft(x, z, r, opt = {}) {
  const R = { x, z, r, r2: (r * 0.9) ** 2, vx: 0, vz: 0, base: -50, top: -50, float: false, life: opt.life ?? rand(75, 140), sink: 0, ph: rand(0, 6.28), cur: rand(0, 6.28), fall: opt.fall || 0, warned: false };
  const g = new THREE.Group();
  const rock = new THREE.Mesh(raftGeo(r), GX.M.rock); rock.castShadow = true; rock.receiveShadow = true; g.add(rock);
  R.glow = new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false });
  const fissures = new THREE.Mesh(RAFT_CRACKS, R.glow);
  fissures.scale.set(r, 1, r); fissures.rotation.y = R.ph; g.add(fissures);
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
function removeRaft(R) { const i = rafts.indexOf(R); if (i >= 0) rafts.splice(i, 1); if (R.mesh.parent) R.mesh.parent.remove(R.mesh); if (R.cloud) return; R.glow.dispose(); R.ringM.dispose(); R.mesh.children[0].geometry.dispose(); }
function clearLavaExtras() { for (const R of rafts.slice()) removeRaft(R); for (const D of drops) { if (D.mesh && D.mesh.parent) D.mesh.parent.remove(D.mesh); if (D.mark && D.mark.parent) D.mark.parent.remove(D.mark); } rafts = []; drops = []; raftHit = null; }
function updateRafts(dt) {
  for (let i = rafts.length - 1; i >= 0; i--) {
    const R = rafts[i];
    if (R.fall || R.cloud) continue;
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
    g.add(GX.makeBalloons(true));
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
  tesoro.gran = null; tesoro.next = V.granEvery || 45;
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
  /* la lava no para nunca: sube hasta que quede uno solo */
  const e = (time - lava.t0) * (V.lavaSpeed || 1); lavaY = -1.2 + 0.05 * e + 0.00012 * e * e + (lava.over ? (time - lava.over) * 0.08 : 0); GX.setLava(true, lavaY);
  if (!lava.warnTop && lavaY > lava.cap - 3) { lava.warnTop = true; banner('¡La lava llega a lo más alto!', 2.6, 'rsb', 'Y no va a parar: quedan las balsas, las torres y los objetos'); }
  if (!lava.over && lavaY > lava.cap) { lava.over = time; lava.dropT = 1e9; for (const R of rafts) if (!R.cloud && R.life > 10) R.life = 10; feed('La lava tapó todo: las balsas se empiezan a hundir', true); }
  /* calor que deforma el aire, brasas que suben y humo */
  GX.setHeat(player.alive ? clamp(1 - (player.pos.y - lavaY) / 16, 0, 1) * 0.85 : 0.35);
  for (let k = 0; k < 3; k++) if (Math.random() < dt * 14) { const x = camPos.x + rand(-28, 28), z = camPos.z + rand(-28, 28); if (terrainH(x, z) < lavaY - 0.3) GX.fx.sparks(V3(x, lavaY + 0.15, z), 2, pick([0xff7a20, 0xffb040, 0xff4a10]), 1.0, 0.09, -2.2, rand(1.3, 2.4)); }
  if (Math.random() < dt * 2.2) { const x = camPos.x + rand(-35, 35), z = camPos.z + rand(-35, 35); if (terrainH(x, z) < lavaY - 0.3) GX.fx.puff(V3(x, lavaY + 0.5, z), 0x2e231e, 2.4, 2.8, 1.1, 0.32); }
  if (matchOver) return;
  const n = aliveCount();
  if (n <= 1) { matchOver = true; endTimer = 2.5; result = { win: player.alive, place: player.alive ? 1 : player.place, survivors: n }; banner(player.alive ? '¡Sobreviviste a la lava!' : 'Fin de la lava', 3, player.alive ? 'rqb' : ''); }
}


/* ---------- partida ---------- */
/* ---------- Modo Eco · misiones de cooperación con tu grabación ---------- */
const ROOM_Y = 65;
const ECO_HEIGHT = 1.65, ECO_RIDE_DELAY = 2.8;
const ECO_PROGRESS_KEY = 'eco-salas-v2';
const ECO_STEP_GEO = new THREE.CylinderGeometry(0.7, 0.58, 0.07, 28); ECO_STEP_GEO.userData.shared = true;
const ECO_STEP_MAT = new THREE.MeshStandardMaterial({
  color: 0x8fe2d6, emissive: 0x258a7b, emissiveIntensity: 0.75,
  roughness: 0.42, transparent: true, opacity: 0.65,
});
const ecoCompleted = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(ECO_PROGRESS_KEY));
  if (Array.isArray(saved)) for (const m of ECO_MISSIONS) if (saved.includes(m.id)) ecoCompleted.add(m.id);
} catch { /* el modo puede jugarse sin almacenamiento */ }
let ecoMissionIndex = Math.max(0, ECO_MISSIONS.findIndex((m) => !ecoCompleted.has(m.id)));
let doble = null;

function setupDoble() {
  GX.storm.set(0, 0, 9999, false);
  stormFogK = 0; GX.setStormFog(0);
  const mission = ECO_MISSIONS[ecoMissionIndex];
  const course = ECO_OPENERS[mission.id] ?? null;
  const room = course ? GX.makeEcoCourseRoom(course) : GX.makeDoubleRoom(mission);
  room.root.position.set(0, ROOM_Y, 0);
  world.add(room.root);
  const eco = makeChar({ name: 'Eco', isClone: true, owner: player, pal: player.pal });
  eco.state = 'ground';
  const deck = new THREE.Mesh(ECO_STEP_GEO, ECO_STEP_MAT);
  deck.position.y = ECO_HEIGHT - 0.035;
  deck.visible = false;
  eco.h.root.add(deck);
  doble = { room, mission, eco, deck, stage: 1, course, frames: [], attempts: 0, firstRecording: 0 };
  bigMap = false;
  $('mapbox').classList.remove('big');
  resetDoble(false);
}
function clearDoble() {
  if (!doble) return;
  for (const k of Object.keys(keys)) keys[k] = false;
  mouseDown = mouseEdge = false;
  doble.room.dispose();
  doble = null;
  delete document.body.dataset.ecoTask;
  delete document.body.dataset.ecoPhase;
  delete document.body.dataset.ecoItems;
  document.querySelector('.te').innerHTML = 'Abrir<br>tomar';
}
function resetDoble(replay) {
  const d = doble, p = player, route = d.course ?? d.mission;
  Object.assign(d, {
    phase: replay ? 'replay' : 'record',
    t: 0, index: 0, held: 0, pressed: false, openness: 0, crossing: false,
    echoReady: !d.mission.echoRelay, relayLeft: d.mission.runnerRelay ? 0 : Infinity,
    riding: false, carried: false, synced: 0, syncTime: 0, recordPair: 0, armed: false,
  });
  /* niveles con objeto: se entrega de nuevo en cada intento (grabar o repetir) */
  d.items = route.items || null;
  p.inv = p.inv.map(() => null); p.sel = -1; p.turboT = 0; p.bootT = 0; p.useCd = 0;
  if (d.items) { d.items.forEach((t, i) => { p.inv[i] = makeGadget(t); }); p.sel = 0; document.body.dataset.ecoItems = '1'; } else delete document.body.dataset.ecoItems;
  renderSlots();
  document.body.dataset.ecoTask = d.course?.kind ?? 'gate';
  document.body.dataset.ecoPhase = d.phase;
  document.querySelector('.te').textContent = d.course ? 'Subir Eco' : 'Abrir';
  p.state = 'ground'; p.onGround = true;
  const offset = replay && d.course?.kind === 'bridge' ? 1.0 : 0;
  p.pos.set(route.start[0] - offset, ROOM_Y, route.start[1]); p.vel.set(0, 0, 0);
  p.yaw = yaw = Math.PI; pitch = -0.29; camDist = 5.4;
  p.phase = 0; p.stepT = 0;
  d.eco.h.root.visible = replay;
  d.deck.visible = replay && Boolean(d.course && d.course.kind !== 'sync');
  if (replay) {
    d.attempts++;
    d.eco.phase = 0;
    positionEcho(d);
    sfxEco();
  } else {
    d.frames.length = 0;
    recordFrame(d);
  }
  for (const key of Object.keys(keys)) keys[key] = false;
  if (TOUCH) touchReset();
  d.room.update(0, d);
  bannerTimer = 0; bannerEl.className = ''; hudT = 0;
}
function recordFrame(d) {
  const p = player;
  d.frames.push({ t: d.t, pos: p.pos.clone(), vel: p.vel.clone(), yaw: p.yaw, onGround: p.onGround, pressed: d.pressed, echoReady: d.echoReady });
}
function positionEcho(d, clock = d.t) {
  // Reproducir por tiempo de simulación, incluidas las entradas y salidas de la placa.
  const f = d.frames, c = d.eco;
  while (d.index + 1 < f.length && f[d.index + 1].t <= clock) d.index++;
  const a = f[d.index], b = f[d.index + 1] || a;
  const k = a === b ? 0 : (clock - a.t) / (b.t - a.t);
  c.pos.lerpVectors(a.pos, b.pos, k);
  c.vel.lerpVectors(a.vel, b.vel, k);
  c.yaw = a.yaw + angDiff(a.yaw, b.yaw) * k;
  c.onGround = a.onGround;
  d.pressed = a.pressed;
  d.echoReady = a.echoReady;
}

function inEcoRelay(p, relay) {
  return relay && p.onGround && Math.hypot(p.pos.x - relay.x, p.pos.z - relay.z) <= relay.r;
}
function ecoMoveAxis(p, axis, other, limit, dimensions, dt) {
  const from = p.pos[axis];
  let to = clamp(from + p.vel[axis] * dt, limit[0], limit[1]);
  for (const wall of doble.mission.barriers) {
    if (p.pos.y >= ROOM_Y + wall.h - 0.015 || Math.abs(p.pos[other] - wall[other]) >= wall[dimensions[1]] / 2 + 0.32) continue;
    const half = wall[dimensions[0]] / 2 + 0.32, a = wall[axis] - half, b = wall[axis] + half;
    if (from <= a && to > a) to = a;
    else if (from >= b && to < b) to = b;
  }
  if (to !== from + p.vel[axis] * dt) p.vel[axis] = 0;
  p.pos[axis] = to;
}
function updateDoble(dt) {
  const d = doble, p = player, m = d.mission;
  if (d.phase === 'won') return;
  if (d.items) { p.useCd = Math.max(0, p.useCd - dt); if (p.turboT > 0) p.turboT -= dt; if (p.bootT > 0) p.bootT -= dt; }
  if (d.course) { updateEcoCourse(dt); return; }
  updatePlayer(dt);
  const gateStop = m.gate[1] + 0.75;
  const priorY = p.pos.y;
  p.vel.y -= GRAV * dt;
  p.pos.y += p.vel.y * dt;
  ecoMoveAxis(p, 'x', 'z', [-10.55, 10.55], ['w', 'depth'], dt);
  ecoMoveAxis(p, 'z', 'x', [-14.55, 12.55], ['depth', 'w'], dt);
  const onPlate = Math.hypot(p.pos.x - m.plate[0], p.pos.z - m.plate[1]) <= m.plateRadius;
  let floorY = ROOM_Y + (onPlate ? (d.phase === 'record' || d.pressed ? 0.143 : 0.183) : 0);
  for (const wall of m.barriers) {
    const top = ROOM_Y + wall.h;
    if (priorY >= top - 0.015 && Math.abs(p.pos.x - wall.x) <= wall.w / 2 && Math.abs(p.pos.z - wall.z) <= wall.depth / 2) floorY = Math.max(floorY, top);
  }
  p.onGround = p.pos.y <= floorY;
  if (p.onGround) { p.pos.y = floorY; p.vel.y = 0; }
  if (d.phase === 'record') {
    if (p.pos.z < gateStop) { p.pos.z = gateStop; p.vel.z = 0; }
    if (!d.echoReady && inEcoRelay(p, m.echoRelay)) { d.echoReady = true; sfxRing(); }
    const pressed = p.onGround && onPlate && d.echoReady;
    if (pressed && !d.pressed) sfxRing();
    d.pressed = pressed;
    d.held = pressed ? d.held + dt : 0;
    if (d.t || p.pos.distanceToSquared(d.frames[0].pos) > 0.00001) {
      d.t += dt;
      recordFrame(d);
    }
    if (d.held >= gateRecordHold(m) - 1e-8) {
      resetDoble(true);
      banner('¡Ahora cruzá!', 1.4, 'eco', 'Tu Eco va a pisar la placa');
    } else if (d.t >= m.limit - 1e-8) {
      resetDoble(false);
      banner('Volvé a grabar', 1.6, '', doubleHint());
    }
  } else {
    d.t += dt;
    positionEcho(d);
    if (inEcoRelay(p, m.runnerRelay)) {
      if (d.relayLeft <= 0) sfxRing();
      d.relayLeft = m.runnerRelaySeconds ?? Infinity;
    } else d.relayLeft = Math.max(0, d.relayLeft - dt);
    const gatePowered = d.pressed && d.relayLeft > 0;
    d.openness = clamp(d.openness + dt * (gatePowered || d.crossing ? 2 : -2), 0, 1);
    if (p.pos.z < gateStop && !d.crossing) {
      if (gatePowered && d.openness >= 0.9 && Math.abs(p.pos.x - m.gate[0]) <= 1.55) d.crossing = true;
      else { p.pos.z = gateStop; p.vel.z = 0; }
    }
    if (d.crossing) {
      if (p.pos.z > gateStop) d.crossing = false;
      else p.pos.x = clamp(p.pos.x, m.gate[0] - 1.55, m.gate[0] + 1.55);
    }
    if (d.crossing && p.pos.z <= m.gate[1] - 2) {
      advanceEcoCourse();
      return;
    } else if (!d.crossing && d.t >= gateReplayLimit(d)) {
      resetDoble(true);
      banner('Otra oportunidad', 1.4, 'eco', doubleHint());
    }
  }
  d.room.update(dt, d);
  animChar(p, dt);
  if (d.phase !== 'record') animChar(d.eco, dt);
}

const gateRecordHold = (mission) => mission.recordHold ?? (mission.id === 'doble-turno' ? mission.hold : 1.15);
const gateReplayLimit = (d) => d.frames.at(-1).t + d.mission.hold - gateRecordHold(d.mission);

function advanceEcoCourse() {
  const d = doble;
  d.firstRecording = d.frames.at(-1).t;
  d.room.dispose();
  d.stage = 2;
  d.course = ECO_COURSES[d.mission.id];
  const backdrop = d.course.backdrop ?? 'isla';
  if (builtKind !== backdrop) {
    buildWorld(backdrop);
    worldUsed = true;
    world.add(player.h.root, d.eco.h.root);
  }
  d.room = GX.makeEcoCourseRoom(d.course);
  d.room.root.position.set(0, ROOM_Y, 0);
  world.add(d.room.root);
  resetDoble(false);
  updateCamera(1);
  banner(d.course.name, 2.2, 'eco', 'Segundo tramo');
  sfxRing();
}

function mountEco() {
  const d = doble, p = player;
  if (!d?.course || d.course.kind === 'sync' || d.phase !== 'replay' || d.riding) return;
  const echo = d.eco.pos;
  if (Math.hypot(p.pos.x - echo.x, p.pos.z - echo.z) > 2.05 || Math.abs(p.pos.y - echo.y) > 2.15) return;
  p.pos.copy(echo);
  p.pos.y += ECO_HEIGHT;
  p.vel.set(0, 0, 0);
  p.onGround = d.riding = true;
  sfxRing();
}

function courseReplayLimit(d) {
  const extra = { lift: 20, bridge: 14, sync: 17 };
  return (d.frames.at(-1)?.t ?? 0) + extra[d.course.kind];
}

function stepEcoCoursePlayer(d, dt) {
  const c = d.course, p = player, echo = d.eco.pos;
  if (d.phase === 'replay') {
    const oldX = echo.x, oldY = echo.y, oldZ = echo.z;
    const lag = c.kind === 'bridge' ? ECO_RIDE_DELAY : 0;
    positionEcho(d, Math.max(0, d.t - lag));
    if (d.riding) {
      p.pos.x += echo.x - oldX;
      p.pos.y += echo.y - oldY;
      p.pos.z += echo.z - oldZ;
    }
  }
  const wasGrounded = p.onGround, prevY = p.pos.y;
  updatePlayer(dt);
  if (c.kind !== 'sync' && wasGrounded && p.vel.y > 0) p.vel.y = Math.max(10.7, p.vel.y);
  p.vel.y -= GRAV * dt;
  p.pos.addScaledVector(p.vel, dt);
  p.pos.x = clamp(p.pos.x, -10.55, 10.55);
  p.pos.z = clamp(p.pos.z, -14.25, 12.4);
  let floor = ROOM_Y;
  if (c.kind === 'bridge' && p.pos.z < c.nearBank && p.pos.z > c.farBank &&
    !(d.phase === 'record' && Math.abs(p.pos.x - c.routeX) <= 1.25)) floor = -Infinity;
  if (c.kind === 'lift' && p.pos.z <= c.platformZ) {
    const top = ROOM_Y + c.platformH;
    if (prevY >= top - 0.035 || p.pos.y >= top) floor = top;
    else { p.pos.z = c.platformZ + 0.08; p.vel.z = Math.max(0, p.vel.z); }
  }
  const deckY = echo.y + ECO_HEIGHT;
  const close = Math.hypot(p.pos.x - echo.x, p.pos.z - echo.z) <= 0.73;
  d.riding = d.phase === 'replay' && c.kind !== 'sync' && close &&
    p.vel.y <= 0 && prevY >= deckY - 0.065 && p.pos.y <= deckY && deckY > floor;
  if (d.riding) {
    floor = deckY;
    if (c.kind === 'bridge' && echo.z < -2 && echo.z > c.farBank) d.carried = true;
  }
  p.onGround = p.pos.y <= floor;
  if (p.onGround) { p.pos.y = floor; p.vel.y = 0; }
}

function recordEcoCourse(d, dt) {
  const c = d.course, p = player;
  const active = d.t > 0 || p.pos.distanceToSquared(d.frames[0].pos) > 0.00001;
  if (!active) return false;
  d.t += dt;
  if (c.kind === 'lift') {
    d.pressed = p.onGround && Math.hypot(p.pos.x - c.plate[0], p.pos.z - c.plate[1]) <= 1.45;
    d.held = d.pressed ? d.held + dt : 0;
    recordFrame(d);
    return d.held >= c.hold - 1e-8;
  }
  if (c.kind === 'bridge') {
    recordFrame(d);
    return p.onGround && Math.hypot(p.pos.x - c.recordGoal[0], p.pos.z - c.recordGoal[1]) <= 1.6;
  }
  const pair = c.pairs[d.recordPair];
  d.pressed = Boolean(pair && inEcoRelay(p, pair.echo));
  d.held = d.pressed ? d.held + dt : 0;
  if (d.held >= c.hold - 1e-8) {
    d.recordPair++;
    d.held = 0;
    sfxRing();
  }
  recordFrame(d);
  return d.recordPair === c.pairs.length;
}

function resolveEcoCourse(d, dt) {
  const c = d.course, p = player;
  if (c.kind === 'sync') {
    const pair = c.pairs[d.synced];
    if (pair) {
      const matched = inEcoRelay(d.eco, pair.echo) && inEcoRelay(p, pair.player);
      d.syncTime = matched ? d.syncTime + dt : 0;
      if (d.syncTime >= 0.24) { d.synced++; d.syncTime = 0; sfxRing(); }
    }
    d.armed = d.synced === c.pairs.length;
  } else if (c.kind === 'bridge') d.armed = d.carried;
  else d.armed = p.pos.y >= ROOM_Y + c.platformH - 0.02;
  if (d.armed && p.onGround && Math.hypot(p.pos.x - c.goal[0], p.pos.z - c.goal[1]) <= 1.6) {
    if (d.stage === 1) { advanceEcoCourse(); return; }
    d.phase = 'won'; matchOver = true; endTimer = 1.45;
    document.body.dataset.ecoPhase = d.phase;
    p.vel.set(0, 0, 0);
    result = { duration: time, attempts: d.attempts, recording: d.firstRecording + d.frames.at(-1).t, crossing: d.t };
    ecoCompleted.add(d.mission.id);
    try { localStorage.setItem(ECO_PROGRESS_KEY, JSON.stringify([...ecoCompleted])); } catch { /* sigue en memoria */ }
    banner('¡Lo lograron!', 1.45, 'eco'); sfxChest(3);
    GX.fx.sparks(p.pos.clone().add(V3(0, 1, 0)), 45, 0x46f2e2, 5, 0.1, 2, 0.9);
  } else if (d.t >= courseReplayLimit(d)) {
    resetDoble(true);
    banner('Otra oportunidad', 1.4, 'eco', courseHint(d));
  }
}

function updateEcoCourse(dt) {
  const d = doble, p = player;
  if (d.phase === 'replay') d.t += dt;
  stepEcoCoursePlayer(d, dt);
  if (p.pos.y < ROOM_Y - 2.8) {
    resetDoble(d.phase === 'replay');
    banner('Volvé al inicio del tramo', 1.3, 'eco', courseHint(d));
  } else if (d.phase === 'record') {
    if (recordEcoCourse(d, dt)) {
      resetDoble(true);
      banner('Ahora resolvelo en equipo', 1.7, 'eco', courseHint(d));
    } else if (d.t >= d.course.limit) {
      resetDoble(false);
      banner('Volvé a grabar', 1.4, '', courseHint(d));
    }
  } else resolveEcoCourse(d, dt);
  d.room.update(dt, d);
  animChar(p, dt);
  if (d.phase !== 'record') animChar(d.eco, dt);
}

function courseHint(d) {
  const c = d.course;
  if (d.phase === 'record') {
    if (c.kind === 'lift') return d.pressed ? 'Quedate sobre la placa' : 'Grabá hasta la placa al pie de la cornisa';
    if (c.kind === 'bridge') return 'Grabá el cruce por la pasarela hasta el muelle';
    return `Grabá el sensor ámbar ${d.recordPair + 1}. Quedate ahí ${c.hold} s`;
  }
  if (c.kind === 'sync') return d.armed ? 'Circuito activo. Andá a la salida' : `Pisá el contacto azul ${d.synced + 1} a la vez que tu Eco`;
  if (c.kind === 'bridge' && d.carried) return 'Bajá en la otra orilla y seguí hasta la salida';
  if (c.kind === 'lift' && d.armed) return 'Seguí por arriba hasta la salida';
  if (d.riding) return c.kind === 'lift' ? 'Saltá desde tu Eco hacia la cornisa' : 'Mantené el equilibrio hasta la otra orilla';
  return TOUCH ? 'Saltá sobre tu Eco o tocá Subir Eco de cerca' : 'Saltá sobre tu Eco o acercate y apretá E';
}

function doubleClock() {
  const d = doble;
  const limit = d.phase === 'record' ? (d.course ?? d.mission).limit : d.course ? courseReplayLimit(d) : gateReplayLimit(d);
  return Math.max(0, Math.ceil(limit - d.t));
}
function doubleHint() {
  const d = doble;
  if (d.phase === 'won') return '¡Sala completa!';
  if (d.items && !d.course) {
    const left = player.inv.filter((it) => it && it.kind === 'g'), on = player.turboT > 0 || player.bootT > 0;
    if (left.length && !on && player.inv[0] && player.inv[0].uses === GADGETS[player.inv[0].type].uses) return `Usá ${d.items.map((t) => ECO_ITEM_NAME[t] || GADGETS[t].n).join(' y ')}: ${TOUCH ? 'tocá Usar' : 'hacé clic'}`;
  }
  if (d.course) return courseHint(d);
  if (d.phase === 'record') {
    if (!d.echoReady) return 'Pisá el sensor ámbar antes de ir a la placa';
    return d.pressed ? 'Quedate sobre la placa' : `Sostené la placa ámbar durante ${gateRecordHold(d.mission)} s`;
  }
  if (d.crossing || d.openness >= 0.9) return '¡Portón abierto! Cruzá hasta la marca';
  if (d.relayLeft <= 0) return 'Pisá el contacto azul para habilitar el portón';
  return d.pressed ? 'El portón se está abriendo' : 'Avanzá hacia el portón del centro';
}

/* =========================================================
   MOTORES NUEVOS: Luz Roja · Pintura · Fútbol · Gigantes · Cazadores de Cofres
   + opciones de las 50 variantes (noche, objetos al empezar, cofres míticos…)
   ========================================================= */
const ENG_BOTS = { luzroja: 39, futbol: 15 };
let nightOn = false, horaPrev = 'mediodia';
function setNight(on) {
  if (on && !nightOn) { horaPrev = GX.todName; nightOn = true; GX.setTimeOfDay('noche'); }
  else if (!on && nightOn) { nightOn = false; GX.setTimeOfDay(horaPrev); }
}
const MITICOS = Object.keys(GADGETS).filter((k) => GADGETS[k].rar >= 6);
function applyVariant() {
  const reals = everyone.filter(real);
  if (V.start) for (const c of reals) for (let k = 0; k < V.start; k++) giveItem(c, randLootItem('chest', 3));
  if (V.jet) for (const c of reals) for (const t of ['jetpack', 'alas', 'ventilador']) giveItem(c, makeGadget(t));
  if (mode === 'esc' && hs) {
    if (V.hide) hs.t = V.hide;
    if (V.dur) hs.dur = V.dur;
    if (V.seekers > 1) {
      const extra = reals.filter((c) => c.role === 'hider' && !c.isPlayer).sort(() => Math.random() - 0.5).slice(0, V.seekers - 1);
      for (const c of extra) { setRole(c, 'seeker'); placeOnGround(c, hs.sx + rand(-4, 4), hs.sz + rand(-2, 2)); }
    }
    if (V.disguised) {
      const kinds = GX.TOUCH.filter((T) => T.kind !== 'pool' && T.kind !== 'arbol');
      for (const c of reals) if (c.role === 'hider' && kinds.length) { const T = pick(kinds); c.disg = T.kind; c.handDisg = true; c.propRy = c.yaw; GX.setProp(c.h, T.kind, T.spec); }
      if (player.role === 'hider') feed('Arrancaste disfrazado: tocá otro objeto para cambiar', true);
    }
  }
  if (V.night) feed('Es de noche: las luces de la ciudad y de la isla te ayudan a ver', true);
}
function variantInfo(k = variant) { return VARIANT_BY[k] || VARIANT_BY[mode] || VARIANT_BY.br; }

/* ---------- plataformas sobre el mar (Luz Roja y Fútbol) ---------- */
function seaArena(W, L) {
  const half = WORLD / 2 - 12;
  for (const ax of ['z', 'x']) for (const sg of [1, -1]) for (let c = 160; c + L / 2 < half; c += 6) {
    const hx = ax === 'z' ? W / 2 : L / 2, hz = ax === 'z' ? L / 2 : W / 2, cx = ax === 'z' ? 0 : sg * c, cz = ax === 'z' ? sg * c : 0;
    let ok = true;
    for (let i = 0; i <= 12 && ok; i++) for (let j = 0; j <= 12 && ok; j++) if (terrainH(cx - hx - 6 + (2 * hx + 12) * i / 12, cz - hz - 6 + (2 * hz + 12) * j / 12) > -0.8) ok = false;
    if (ok) return arenaFrame({ cx, cz, hx, hz, ax, sg, y: 1.7, W, L });
  }
  return arenaFrame({ cx: 0, cz: 0, hx: W / 2, hz: L / 2, ax: 'z', sg: 1, y: Math.max(60, terrainH(0, 0) + 40), W, L });
}
/* s: a lo largo (hacia la isla), u: a lo ancho */
function arenaFrame(A) {
  const f = A.ax === 'z' ? { x: 0, z: -A.sg } : { x: -A.sg, z: 0 };
  A.f = f; A.r = { x: -f.z, z: f.x };
  A.w = (s, u) => ({ x: A.cx + A.f.x * s + A.r.x * u, z: A.cz + A.f.z * s + A.r.z * u });
  A.l = (x, z) => ({ s: (x - A.cx) * A.f.x + (z - A.cz) * A.f.z, u: (x - A.cx) * A.r.x + (z - A.cz) * A.r.z });
  A.yawF = Math.atan2(f.x, f.z);
  return A;
}
function arenaBox(A, s0, s1, u0, u1, y0, y1, mesh) {
  const a = A.w(s0, u0), b = A.w(s1, u1);
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
  const S = { kind: 'box', minX, maxX, minZ, maxZ, minY: y0, maxY: y1, res: 'stone', hp: 1e12, arena: true };
  addSolid(S, [proxy(PBOX, (minX + maxX) / 2, (y0 + y1) / 2, (minZ + maxZ) / 2, maxX - minX, y1 - y0, maxZ - minZ)]);
  if (mesh) { mesh.position.set((minX + maxX) / 2, (y0 + y1) / 2, (minZ + maxZ) / 2); mesh.scale.set(maxX - minX, y1 - y0, maxZ - minZ); world.add(mesh); }
  return S;
}
const ARENA_SIDE = new THREE.MeshStandardMaterial({ color: 0x8d9297, roughness: 0.88, metalness: 0.05 });
const ARENA_GLASS = new THREE.MeshStandardMaterial({ color: 0x9fd8ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.1, depthWrite: false });
const ARENA_STEEL = new THREE.MeshStandardMaterial({ color: 0xd9dde2, roughness: 0.3, metalness: 0.85 });
function buildArena(A, draw, rails) {
  const th = 3, ppm = Math.min(10, 2048 / Math.max(2 * A.hx, 2 * A.hz));
  const cv = document.createElement('canvas'); cv.width = Math.round(2 * A.hx * ppm); cv.height = Math.round(2 * A.hz * ppm);
  const x = cv.getContext('2d');
  /* dibujo en coordenadas de la pista (s, u) en metros */
  x.setTransform(ppm * A.f.x, ppm * A.f.z, ppm * A.r.x, ppm * A.r.z, ppm * A.hx, ppm * A.hz);
  draw(x, A);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const topM = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2 * A.hx, th, 2 * A.hz), [ARENA_SIDE, ARENA_SIDE, topM, ARENA_SIDE, ARENA_SIDE, ARENA_SIDE]);
  deck.position.set(A.cx, A.y - th / 2, A.cz); deck.receiveShadow = true; deck.castShadow = true; world.add(deck);
  arenaBox(A, -A.L / 2, A.L / 2, -A.W / 2, A.W / 2, A.y - th, A.y, null);
  /* pilotes que bajan al mar */
  const PIL = new THREE.CylinderGeometry(0.7, 0.9, 14, 12);
  for (let s = -A.L / 2 + 5; s <= A.L / 2 - 5; s += 14) for (const u of [-A.W / 2 + 3, A.W / 2 - 3]) { const q = A.w(s, u), m = new THREE.Mesh(PIL, ARENA_SIDE); m.position.set(q.x, A.y - th - 7, q.z); m.castShadow = true; world.add(m); }
  /* barandas de vidrio con pasamanos */
  for (const [s0, s1, u0, u1] of rails) {
    arenaBox(A, s0, s1, u0, u1, A.y, A.y + 2.2, new THREE.Mesh(BOXG, ARENA_GLASS));
    const a = A.w(s0, u0), b = A.w(s1, u1), bar = new THREE.Mesh(BOXG, ARENA_STEEL);
    bar.position.set((a.x + b.x) / 2, A.y + 2.25, (a.z + b.z) / 2); bar.scale.set(Math.max(0.14, Math.abs(b.x - a.x)), 0.12, Math.max(0.14, Math.abs(b.z - a.z))); world.add(bar);
  }
  return deck;
}
function placeAt(c, x, y, z, yaw = c.yaw) { c.state = 'ground'; c.onGround = true; c.pos.set(x, y + 0.05, z); c.vel.set(0, 0, 0); c.yaw = yaw; c.h.root.visible = true; c.fly = null; c.grap = null; }
const arenaCam = (A) => { yaw = player.yaw; pitch = -0.12; camDist = 4.6; bigMap = false; $('mapbox').classList.remove('big'); };

/* ---------- Luz Roja, Luz Verde ---------- */
let lr = null;
const LR_W = 36, LR_L = 150;
function setupLuzRoja() {
  const A = seaArena(LR_W, LR_L), L = LR_L, fin = L / 2 - 16;
  buildArena(A, (x) => {
    x.fillStyle = '#3b3f44'; x.fillRect(-L / 2, -LR_W / 2, L, LR_W);
    for (let i = 0; i < 2600; i++) { const g = 50 + Math.random() * 40 | 0; x.fillStyle = `rgba(${g},${g},${g + 4},.5)`; x.fillRect(rand(-L / 2, L / 2), rand(-LR_W / 2, LR_W / 2), 0.12, 0.12); }
    x.fillStyle = '#e8e8e2'; for (let u = -LR_W / 2 + 6; u < LR_W / 2 - 1; u += 6) for (let s = -L / 2 + 14; s < fin - 2; s += 6) x.fillRect(s, u - 0.08, 3, 0.16);
    x.fillStyle = '#f2c230'; x.fillRect(-L / 2, -LR_W / 2 + 0.3, L, 0.25); x.fillRect(-L / 2, LR_W / 2 - 0.55, L, 0.25);
    x.fillStyle = '#ffffff'; x.fillRect(-L / 2 + 11, -LR_W / 2, 0.6, LR_W);
    x.save(); x.fillStyle = 'rgba(255,255,255,.8)'; x.font = '900 4px Nunito, sans-serif'; x.textAlign = 'center'; x.translate(-L / 2 + 15, 0); x.rotate(-Math.PI / 2); x.fillText('LARGADA', 0, 0); x.restore();
    for (let k = 0; k < LR_W / 1.2; k++) for (let r = 0; r < 2; r++) { x.fillStyle = (k + r) % 2 ? '#111' : '#f4f4f4'; x.fillRect(fin + r * 1.2, -LR_W / 2 + k * 1.2, 1.2, 1.2); }
    x.save(); x.fillStyle = 'rgba(255,255,255,.85)'; x.font = '900 5px Nunito, sans-serif'; x.textAlign = 'center'; x.translate(fin + 7, 0); x.rotate(-Math.PI / 2); x.fillText('META', 0, 0); x.restore();
  }, [[-L / 2, L / 2, -LR_W / 2, -LR_W / 2 + 0.3], [-L / 2, L / 2, LR_W / 2 - 0.3, LR_W / 2], [-L / 2, -L / 2 + 0.3, -LR_W / 2, LR_W / 2], [L / 2 - 0.3, L / 2, -LR_W / 2, LR_W / 2]]);
  /* el Guardián Eco: un gigante de 9 metros que mira hacia la largada cuando hay luz roja */
  const av = SHOP.randomAvatar(), H = GX.makeHumanoid(av.pal, false), g = A.w(L / 2 - 6, 0);
  H.root.position.set(g.x, A.y, g.z); H.root.scale.setScalar(6.5); H.glider.visible = false; H.root.rotation.y = A.yawF; world.add(H.root);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 13, 10), ARENA_STEEL), lp = A.w(L / 2 - 6, 10);
  pole.position.set(lp.x, A.y + 6.5, lp.z); world.add(pole);
  const lampM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x2bff6a, emissiveIntensity: 3 });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 16), lampM); lamp.position.set(lp.x, A.y + 13.6, lp.z); world.add(lamp);
  const glow = glowSprite(0xffffff, 9, 0.5); glow.position.copy(lamp.position); world.add(glow);
  lr = { A, L, fin, phase: 'count', t: 5, time: 0, dur: V.dur || 180, order: [], guard: H, lamp, lampM, glow, turnAt: 0, gy: A.yawF };
  const reals = everyone.filter(real);
  reals.forEach((c, i) => {
    const row = Math.floor(i / 10), col = i % 10, q = A.w(-L / 2 + 10 - row * 1.5, -LR_W / 2 + 3 + col * ((LR_W - 6) / 9));
    placeAt(c, q.x, A.y, q.z, A.yawF); c.score = 0; c.finishT = 0; c.lrBack = 0; c.frozenT = 5; c.lrLane = rand(-LR_W / 2 + 3, LR_W / 2 - 3);
  });
  arenaCam(A);
  banner('Luz Roja, Luz Verde', 4, '', 'Con luz verde corré · con luz roja quedate QUIETO');
  feed('Si el Guardián te ve moverte con luz roja, volvés a la largada', true);
}
function lrProgress(c) { return lr.A.l(c.pos.x, c.pos.z).s + lr.L / 2; }
function lrSetLamp(col) { lr.lampM.emissive.setHex(col); lr.glow.material = glowSprite(col, 9, 0.5).material; }
function updateLuzRoja(dt) {
  const R = lr, A = R.A;
  R.t -= dt; if (R.phase !== 'count') R.time += dt;
  /* el Guardián se da vuelta */
  const want = R.phase === 'red' || R.phase === 'turn' ? A.yawF + Math.PI : A.yawF;
  R.gy += angDiff(R.gy, want) * Math.min(1, dt * (R.phase === 'turn' ? 5 : 3)); R.guard.root.rotation.y = R.gy;
  GX.setHeld(R.guard, null, false);
  GX.poseHumanoid(R.guard, { dt, near: true, dist: 30, swim: false, phase: 0, speed: 0, t: renderTime, idle: true, state: 'ground', dead: 0, armed: false, aim: 0, reload: 0, recoil: 0, using: false, tool: false, swing: 0, emote: null });
  if (R.t <= 0) {
    if (R.phase === 'count' || R.phase === 'red') {
      R.phase = 'green'; R.t = rand(1.8, 4.4); lrSetLamp(0x2bff6a);
      for (const b of bots) if (b.ai) b.ai.hold = false;
      if (player.alive && !player.finishT) banner('¡LUZ VERDE!', 1.2, 'rqb'); sTone(660, 0.18, 0.08, 'triangle', 880);
    } else if (R.phase === 'green') {
      R.phase = 'turn'; R.t = 0.7; R.turnAt = time; lrSetLamp(0xffc21a); sTone(520, 0.4, 0.07, 'square', 260);
      for (const b of bots) b.lrReact = rand(0.15, 1.25) * (b.pers && b.pers.label === 'cauteloso' ? 0.6 : 1);
    } else if (R.phase === 'turn') {
      R.phase = 'red'; R.t = rand(2.6, 4.6); lrSetLamp(0xff2b3a); R.redAt = time;
      for (const c of everyone) { c.lrX = c.pos.x; c.lrZ = c.pos.z; }
      if (player.alive && !player.finishT) banner('¡LUZ ROJA!', 1.2, 'rsb', 'No te muevas'); sTone(180, 0.5, 0.09, 'sawtooth', 120);
    }
  }
  /* reacción de los bots: frenan un rato después de que el Guardián empieza a darse vuelta */
  if (R.phase === 'turn' || R.phase === 'red') for (const b of bots) if (b.alive && b.ai && !b.ai.hold && time - R.turnAt > (b.lrReact || 0.5)) { b.ai.hold = true; b.vel.x = b.vel.z = 0; }
  for (const c of everyone) {
    if (!real(c) || !c.alive) continue;
    const pr = lrProgress(c);
    if (!c.finishT) c.score = Math.max(0, Math.floor(pr));
    if (!c.finishT && pr >= R.fin + R.L / 2) {
      c.finishT = R.time; R.order.push(c); c.place = R.order.length; c.score = 10000 - c.place;
      if (c.isPlayer) { banner(`¡Llegaste ${c.place}º!`, 2.6, 'rqb'); sfxChest(3); ecoGain(40); }
      else if (R.order.length <= 3) feed(`${esc(c.name)} llegó ${R.order.length}º`, false, true);
      if (c.ai) { c.ai.hold = true; c.vel.x = c.vel.z = 0; }
    }
    if (R.phase === 'red' && !c.finishT && time - R.redAt > 0.35 && Math.hypot(c.pos.x - c.lrX, c.pos.z - c.lrZ) > 0.5) lrCaught(c);
  }
  if (!matchOver && (R.order.length >= 15 || R.time >= R.dur || R.order.length >= everyone.filter(real).length)) {
    matchOver = true; endTimer = 2.5; result = { place: player.finishT ? player.place : placeOf(player) };
    banner(R.order.length >= 15 ? '¡Ya llegaron 15!' : '¡Tiempo!', 2.5);
  }
}
function lrCaught(c) {
  const R = lr, A = R.A, q = A.w(-R.L / 2 + rand(2, 5), rand(-LR_W / 2 + 3, LR_W / 2 - 3));
  GX.fx.sparks(V3(c.pos.x, c.pos.y + 1, c.pos.z), 26, 0xff2b3a, 5, 0.1, 2, 0.6);
  placeAt(c, q.x, A.y, q.z, A.yawF); c.lrX = q.x; c.lrZ = q.z; c.lrBack++;
  GX.fx.ring(V3(q.x, A.y + 0.2, q.z), 3, 0xff2b3a, 0.5, true);
  if (c.isPlayer) { banner('¡Te moviste!', 2, 'rsb', 'Volvés a la largada'); sTone(150, 0.3, 0.09, 'square', 90); stats.tags++; }
  else if (player && Math.abs(lrProgress(c) - lrProgress(player)) < 25) feed(`${esc(c.name)} se movió y volvió a la largada`);
}
function thinkLuzRoja(b) {
  const R = lr, ai = b.ai;
  if (b.finishT) { ai.goal = null; return; }
  if (R.phase === 'green' || R.phase === 'count') {
    const q = R.A.w(R.fin + 6, b.lrLane);
    goalTo(ai, q.x, q.z, R.A.y, 'move', null, 3); ai.sprint = b.lrSprint ?? (b.lrSprint = Math.random() < 0.55);
    if (R.phase === 'green' && R.t > 1.6 && Math.random() < 0.12) botUse(b, 'turbo') || botUse(b, 'botas') || botUse(b, 'patineta');
  }
}

/* ---------- Pintura en Equipos ---------- */
let pnt = null;
const PNT_CELL = 3.2, PNT_COL = [new THREE.Color(0xff3d4d), new THREE.Color(0x2f8bff)];
let PNT_GEO = null, PNT_MAT = null;
function pntSplat() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
  x.fillStyle = '#fff';
  for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), r = rand(0, 34), s = rand(10, 30); x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, 6.28); x.fill(); }
  for (let i = 0; i < 14; i++) { const a = rand(0, 6.28), r = rand(40, 58), s = rand(2, 6); x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, 6.28); x.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function setupPintura() {
  if (!PNT_GEO) { PNT_GEO = new THREE.PlaneGeometry(1, 1); PNT_GEO.rotateX(-Math.PI / 2); PNT_GEO.userData.shared = true; PNT_MAT = new THREE.MeshStandardMaterial({ map: pntSplat(), transparent: true, alphaTest: 0.35, roughness: 0.35, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false }); }
  const cap = 22000, mesh = new THREE.InstancedMesh(PNT_GEO, PNT_MAT, cap); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = 2; world.add(mesh);
  const E = CITY.E + 20, n = Math.ceil(2 * E / PNT_CELL);
  const cv = document.createElement('canvas'); cv.width = cv.height = MW;
  pnt = { t: V.dur || 180, cells: new Map(), counts: [0, 0], mesh, cap, lo: 1e9, hi: -1, total: n * n * 0.82, cv, cx: cv.getContext('2d') };
  const all = everyone.filter(real).sort(() => Math.random() - 0.5);
  all.forEach((c, i) => {
    c.team = i % 2; c.score = 0; c.sprayT = 0; addTeamMark(c);
    const x = (c.team ? 1 : -1) * CITY.P * 3 + rand(-4, 4), z = rand(-CITY.P * 2, CITY.P * 2);
    placeOnGround(c, x, z); c.yaw = c.team ? -Math.PI / 2 : Math.PI / 2; c.protT = 3;
  });
  placeSpecials();
  yaw = player.yaw; pitch = -0.2; camDist = 4.4; bigMap = false; $('mapbox').classList.remove('big');
  banner('Pintura en Equipos', 4, '', `Sos del equipo ${TEAM_N[player.team]} · todo lo que pisás se pinta · clic: chorro de pintura`);
  feed(`Tu equipo: <b style="color:${TEAM_CSS[player.team]}">${TEAM_N[player.team]}</b> · gana el que pinta más ciudad en ${fmtTime(pnt.t)}`, true, true);
}
const _pm = new THREE.Matrix4(), _pq = new THREE.Quaternion(), _ps = V3(), _pp = V3(), _py = V3(0, 1, 0);
function paintCell(x, z, y, team, by) {
  const i = Math.floor(x / PNT_CELL), j = Math.floor(z / PNT_CELL), k = (i + 4096) * 8192 + (j + 4096);
  let C = pnt.cells.get(k);
  if (C && C.team === team) return false;
  if (C) pnt.counts[C.team]--;
  else { if (pnt.mesh.count >= pnt.cap) return false; C = { idx: pnt.mesh.count++ }; pnt.cells.set(k, C); }
  C.team = team; pnt.counts[team]++;
  if (by) by.score++;
  const cx = (i + 0.5) * PNT_CELL, cz = (j + 0.5) * PNT_CELL;
  _pq.setFromAxisAngle(_py, Math.random() * 6.28); _ps.setScalar(PNT_CELL * rand(1.15, 1.45)); _pp.set(cx, y + 0.06, cz);
  pnt.mesh.setMatrixAt(C.idx, _pm.compose(_pp, _pq, _ps)); pnt.mesh.setColorAt(C.idx, PNT_COL[team]);
  pnt.lo = Math.min(pnt.lo, C.idx); pnt.hi = Math.max(pnt.hi, C.idx);
  const s = Math.max(2, PNT_CELL * MW / WORLD); pnt.cx.fillStyle = TEAM_CSS[team]; pnt.cx.fillRect(w2m(cx) - s / 2, w2m(cz) - s / 2, s, s);
  return true;
}
function sprayPaint(c, dirYaw) {
  if (c.sprayT > 0 || !c.alive || c.frozenT > 0) return;
  c.sprayT = 0.14;
  const fx = Math.sin(dirYaw), fz = Math.cos(dirYaw), col = TEAM_HEX[c.team];
  for (let d = 1.6; d <= 9.6; d += 1.6) {
    const x = c.pos.x + fx * d, z = c.pos.z + fz * d, y = groundHeight(x, z, c.pos.y + 1.4);
    if (y > c.pos.y + 1.4 || y < c.pos.y - 4) break;
    paintCell(x, z, y, c.team, c);
  }
  if (volAt(c.pos) > 0.05) {
    for (let k = 0; k < 4; k++) { const d = rand(1.2, 8.5); GX.fx.sparks(V3(c.pos.x + fx * d, c.pos.y + 1.2 - d * 0.1, c.pos.z + fz * d), 2, col, 1.4, 0.16, 6, 0.35); }
    if (c.isPlayer) sNoise(0.025, 0.12, 2200);
  }
}
function updatePintura(dt) {
  pnt.t -= dt;
  for (const c of everyone) {
    if (!real(c) || !c.alive) continue;
    if (c.sprayT > 0) c.sprayT -= dt;
    if (c.onGround && !c.swimming) { paintCell(c.pos.x, c.pos.z, c.pos.y, c.team, c); if (Math.hypot(c.vel.x, c.vel.z) > 4) { paintCell(c.pos.x + 1.6, c.pos.z, c.pos.y, c.team, c); paintCell(c.pos.x - 1.6, c.pos.z, c.pos.y, c.team, c); paintCell(c.pos.x, c.pos.z + 1.6, c.pos.y, c.team, c); paintCell(c.pos.x, c.pos.z - 1.6, c.pos.y, c.team, c); } }
    if (c.ai && c.ai.spray && Math.hypot(c.vel.x, c.vel.z) > 1) sprayPaint(c, c.yaw);
  }
  /* se sube a la placa solo el tramo que cambió en este cuadro */
  if (pnt.hi >= pnt.lo) {
    const M = pnt.mesh.instanceMatrix, C = pnt.mesh.instanceColor;
    M.clearUpdateRanges(); M.addUpdateRange(pnt.lo * 16, (pnt.hi - pnt.lo + 1) * 16); M.needsUpdate = true;
    if (C) { C.clearUpdateRanges(); C.addUpdateRange(pnt.lo * 3, (pnt.hi - pnt.lo + 1) * 3); C.needsUpdate = true; }
    pnt.lo = 1e9; pnt.hi = -1;
  }
  if (pnt.t <= 0 && !matchOver) {
    const [a, b] = pnt.counts; matchOver = true; endTimer = 2.5;
    result = { win: a === b ? -1 : a > b ? 0 : 1, pct: [pctOf(0), pctOf(1)] };
    banner(result.win === -1 ? '¡Empate!' : `¡Gana el equipo ${TEAM_N[result.win]}!`, 3, result.win === player.team ? 'rqb' : '');
  }
}
const pctOf = (t) => Math.round((pnt.counts[t] / pnt.total) * 1000) / 10;
function thinkPintura(b) {
  const ai = b.ai;
  ai.spray = true; grabNear(b);
  if (!ai.goal || ai.arrived || time > ai.goalExp) {
    let best = null, bs = -1e9;
    for (let k = 0; k < 7; k++) {
      const q = cityStreet(), i = Math.floor(q.x / PNT_CELL), j = Math.floor(q.z / PNT_CELL), C = pnt.cells.get((i + 4096) * 8192 + (j + 4096));
      const sc = (C ? (C.team === b.team ? -40 : 25) : 18) - Math.hypot(q.x - b.pos.x, q.z - b.pos.z) * 0.12 + rand(0, 12);
      if (sc > bs) { bs = sc; best = q; }
    }
    goalTo(ai, best.x, best.z, undefined, 'move', null, rand(6, 11));
  }
  ai.sprint = Math.random() < 0.8;
}

/* ---------- Fútbol de Ecos ---------- */
let fut = null;
const FB_W = 50, FB_L = 84, FB_GL = 37, FB_GW = 5.2, FB_GH = 3.2, FB_SIDE = 23.5;
const FB_SLOTS = [[-35, 0], [-26, -11], [-26, 11], [-19, 0], [-12, -16], [-12, 16], [-6, -5], [-6, 5]];
function soccerBall(R) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, base = new THREE.IcosahedronGeometry(1, 0), bp = base.attributes.position;
  const vs = []; for (let i = 0; i < bp.count; i++) { const v = V3(bp.getX(i), bp.getY(i), bp.getZ(i)).normalize(); if (!vs.some((w) => w.distanceTo(v) < 1e-3)) vs.push(v); }
  const col = new Float32Array(p.count * 3), c = V3();
  for (let i = 0; i < p.count; i += 3) {
    c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(V3(p.getX(i + k), p.getY(i + k), p.getZ(i + k))); c.normalize();
    const black = vs.some((v) => v.dot(c) > 0.935), k = black ? 0.06 : 0.95;
    for (let q = 0; q < 3; q++) { col[(i + q) * 3] = k; col[(i + q) * 3 + 1] = k; col[(i + q) * 3 + 2] = k; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, flatShading: true }));
  m.scale.setScalar(R); m.castShadow = true; return m;
}
function setupFutbol() {
  const A = seaArena(FB_W, FB_L), R = V.ballR || 0.55;
  buildArena(A, (x) => {
    for (let s = -FB_L / 2, k = 0; s < FB_L / 2; s += 6, k++) { x.fillStyle = k % 2 ? '#3f9a3a' : '#4aa944'; x.fillRect(s, -FB_W / 2, 6, FB_W); }
    for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(${20 + Math.random() * 40 | 0},${90 + Math.random() * 70 | 0},20,.35)`; x.fillRect(rand(-FB_L / 2, FB_L / 2), rand(-FB_W / 2, FB_W / 2), 0.1, 0.3); }
    x.strokeStyle = '#f6f6f0'; x.lineWidth = 0.18;
    x.strokeRect(-FB_GL, -FB_SIDE, FB_GL * 2, FB_SIDE * 2);
    x.beginPath(); x.moveTo(0, -FB_SIDE); x.lineTo(0, FB_SIDE); x.stroke();
    x.beginPath(); x.arc(0, 0, 7, 0, 6.29); x.stroke();
    x.fillStyle = '#f6f6f0'; x.beginPath(); x.arc(0, 0, 0.3, 0, 6.29); x.fill();
    for (const sg of [-1, 1]) {
      x.strokeRect(sg > 0 ? FB_GL - 13 : -FB_GL, -15, 13, 30); x.strokeRect(sg > 0 ? FB_GL - 5 : -FB_GL, -8, 5, 16);
      x.beginPath(); x.arc(sg * (FB_GL - 9), 0, 0.25, 0, 6.29); x.fill();
      x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(sg > 0 ? FB_GL : -FB_GL - 3.4, -FB_GW, 3.4, 0.1); x.fillRect(sg > 0 ? FB_GL : -FB_GL - 3.4, FB_GW - 0.1, 3.4, 0.1);
    }
  }, [[-FB_L / 2, FB_L / 2, -FB_W / 2, -FB_W / 2 + 0.3], [-FB_L / 2, FB_L / 2, FB_W / 2 - 0.3, FB_W / 2], [-FB_L / 2, -FB_L / 2 + 0.3, -FB_W / 2, FB_W / 2], [FB_L / 2 - 0.3, FB_L / 2, -FB_W / 2, FB_W / 2]]);
  /* arcos con red */
  const netCv = document.createElement('canvas'); netCv.width = netCv.height = 64; const nx = netCv.getContext('2d'); nx.strokeStyle = '#fff'; nx.lineWidth = 3; for (let i = 0; i <= 64; i += 16) { nx.beginPath(); nx.moveTo(i, 0); nx.lineTo(i, 64); nx.moveTo(0, i); nx.lineTo(64, i); nx.stroke(); }
  const netT = new THREE.CanvasTexture(netCv); netT.wrapS = netT.wrapT = THREE.RepeatWrapping;
  const netM = new THREE.MeshStandardMaterial({ map: netT, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8, color: 0xffffff });
  const postM = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3, metalness: 0.2 });
  for (const sg of [-1, 1]) {
    const back = sg * (FB_GL + 3.2);
    for (const u of [-FB_GW, FB_GW]) arenaBox(A, sg * FB_GL - 0.14, sg * FB_GL + 0.14, u - 0.14, u + 0.14, A.y, A.y + FB_GH, new THREE.Mesh(BOXG, postM));
    const bar = arenaBox(A, sg * FB_GL - 0.14, sg * FB_GL + 0.14, -FB_GW, FB_GW, A.y + FB_GH - 0.25, A.y + FB_GH, new THREE.Mesh(BOXG, postM));
    for (const u of [-FB_GW, FB_GW]) arenaBox(A, Math.min(sg * FB_GL, back), Math.max(sg * FB_GL, back), u - 0.05, u + 0.05, A.y, A.y + FB_GH, null);
    arenaBox(A, back - 0.05, back + 0.05, -FB_GW, FB_GW, A.y, A.y + FB_GH, null);
    const mk = (w, h, s, u, y, ry) => { const g = new THREE.PlaneGeometry(w, h), m = new THREE.Mesh(g, netM); const q = A.w(s, u); m.position.set(q.x, y, q.z); m.rotation.y = ry; m.material.map.repeat.set(w, h); world.add(m); return m; };
    mk(2 * FB_GW, FB_GH, back, 0, A.y + FB_GH / 2, A.yawF);
    for (const u of [-FB_GW, FB_GW]) mk(3.2, FB_GH, sg * (FB_GL + 1.6), u, A.y + FB_GH / 2, A.yawF + Math.PI / 2);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * FB_GW, 3.2), netM), q = A.w(sg * (FB_GL + 1.6), 0); top.position.set(q.x, A.y + FB_GH, q.z); top.rotation.set(-Math.PI / 2, 0, Math.atan2(-A.r.z, A.r.x)); world.add(top);
  }
  const ball = soccerBall(R); world.add(ball);
  fut = { A, R, ball, s: 0, u: 0, y: A.y + R, vs: 0, vu: 0, vy: 0, score: [0, 0], t: V.dur || 240, reset: 0, last: null, kickCd: new Map(), chT: 0, chasers: [[], []] };
  const all = everyone.filter(real).sort(() => Math.random() - 0.5);
  const teams = [[], []]; all.forEach((c, i) => { c.team = i % 2; c.score = 0; addTeamMark(c); teams[c.team].push(c); });
  for (const T of teams) { const pi = T.indexOf(player); if (pi >= 0) { T.splice(pi, 1); T.splice(6, 0, player); } T.forEach((c, i) => { c.fbSlot = i % FB_SLOTS.length; c.fbKeeper = c.fbSlot === 0 && !c.isPlayer; }); }
  fbKickoff();
  arenaCam(A);
  banner('Fútbol de Ecos', 4, '', `Equipo ${TEAM_N[player.team]} · corré contra la pelota o pateala con clic`);
  feed(`Tu equipo: <b style="color:${TEAM_CSS[player.team]}">${TEAM_N[player.team]}</b> · atacás hacia el arco ${player.team === 0 ? 'del fondo' : 'de la isla'}`, true, true);
}
const fbSide = (c) => (c.team === 0 ? 1 : -1); /* el equipo 0 ataca hacia +s */
function fbKickoff() {
  const F = fut, A = F.A;
  F.s = 0; F.u = 0; F.y = A.y + F.R + 0.02; F.vs = F.vu = F.vy = 0; F.reset = 0;
  for (const c of everyone) {
    if (!real(c) || c.team === undefined) continue;
    const [s0, u0] = FB_SLOTS[c.fbSlot], sd = fbSide(c), q = A.w(s0 * sd, u0 * sd);
    placeAt(c, q.x, A.y, q.z, Math.atan2(A.f.x * sd, A.f.z * sd)); c.frozenT = 1.2;
  }
  if (player.team !== undefined) yaw = player.yaw;
}
function fbLocal(c) { return fut.A.l(c.pos.x, c.pos.z); }
function fbKick(c, ws, wu, power, lift) {
  const F = fut;
  if ((F.kickCd.get(c) || 0) > time || F.reset > 0) return false;
  const q = fbLocal(c), ds = F.s - q.s, du = F.u - q.u, d = Math.hypot(ds, du);
  if (d > F.R + 1.7 || F.y - F.A.y > F.R + 2.2) return false;
  const L = Math.hypot(ws, wu) || 1;
  F.vs = (ws / L) * power; F.vu = (wu / L) * power; F.vy = lift; F.last = c; F.kickCd.set(c, time + 0.45);
  c.swingT = c.swingDur = 0.3;
  const w = F.A.w(F.s, F.u); GX.fx.puff(V3(w.x, F.y - F.R * 0.6, w.z), 0xdfe8d8, 0.8, 0.6, 0.2, 0.3);
  if (volAt(c.pos) > 0.05) sTone(110, 0.09, 0.12 * volAt(c.pos), 'sine', 60);
  return true;
}
function fbPlayerKick(p) {
  const F = fut, A = F.A, ws = Math.sin(yaw) * A.f.x + Math.cos(yaw) * A.f.z, wu = Math.sin(yaw) * A.r.x + Math.cos(yaw) * A.r.z;
  if (fbKick(p, ws, wu, 25, 4 + clamp(pitch + 0.15, 0, 0.9) * 13)) stats.tags++;
}
function updateFutbol(dt) {
  const F = fut, A = F.A, R = F.R;
  F.t -= dt;
  if (F.reset > 0) { F.reset -= dt; if (F.reset <= 0) fbKickoff(); }
  else {
    /* física de la pelota */
    F.vy -= 22 * G_MUL * dt;
    F.s += F.vs * dt; F.u += F.vu * dt; F.y += F.vy * dt;
    const floor = A.y + R;
    if (F.y < floor) { F.y = floor; if (F.vy < -2) { F.vy = -F.vy * 0.55; if (volAt(A.w(F.s, F.u)) > 0.05) sTone(90, 0.05, 0.05, 'sine'); } else F.vy = 0; }
    const onG = F.y <= floor + 0.02, drag = Math.exp(-(onG ? 0.75 : 0.12) * dt); F.vs *= drag; F.vu *= drag;
    const sideU = FB_W / 2 - 0.35 - R;
    if (Math.abs(F.u) > sideU) { F.u = Math.sign(F.u) * sideU; F.vu = -F.vu * 0.7; }
    const inMouth = Math.abs(F.u) < FB_GW - R * 0.4 && F.y - A.y < FB_GH - R * 0.3;
    if (!inMouth && Math.abs(F.s) > FB_GL - R && Math.abs(F.s) < FB_GL + 1) { F.s = Math.sign(F.s) * (FB_GL - R); F.vs = -F.vs * 0.7; }
    if (Math.abs(F.s) > FB_GL + 3.1 - R) { F.s = Math.sign(F.s) * (FB_GL + 3.1 - R); F.vs = -F.vs * 0.2; }
    if (Math.abs(F.s) > FB_GL - R && inMouth && Math.abs(F.u) > FB_GW - R) { F.u = Math.sign(F.u) * (FB_GW - R); F.vu = -F.vu * 0.4; }
    if (Math.abs(F.s) > FB_GL + R && inMouth && !matchOver) fbGoal(F.s > 0 ? 0 : 1);
    /* empujar la pelota corriendo */
    for (const c of everyone) {
      if (!real(c) || !c.alive || c.team === undefined) continue;
      if (c.pos.y > F.y + R || c.pos.y + 1.8 < F.y - R) continue;
      const q = fbLocal(c), ds = F.s - q.s, du = F.u - q.u, d = Math.hypot(ds, du), rr = R + 0.45;
      if (d >= rr || d < 1e-4) continue;
      const ns = ds / d, nu = du / d;
      F.s = q.s + ns * rr; F.u = q.u + nu * rr;
      const cvs = c.vel.x * A.f.x + c.vel.z * A.f.z, cvu = c.vel.x * A.r.x + c.vel.z * A.r.z;
      const rel = (F.vs - cvs) * ns + (F.vu - cvu) * nu;
      if (rel < 0.8) { const k = 0.8 - rel + Math.hypot(cvs, cvu) * 0.12; F.vs += ns * k; F.vu += nu * k; }
      F.last = c;
    }
  }
  const w = A.w(F.s, F.u); F.ball.position.set(w.x, F.y, w.z);
  const sp = Math.hypot(F.vs, F.vu);
  if (sp > 0.05) { const wx = F.vs * A.f.x + F.vu * A.r.x, wz = F.vs * A.f.z + F.vu * A.r.z; _ax.set(wz, 0, -wx).normalize(); F.ball.rotateOnWorldAxis(_ax, (sp * dt) / R); }
  fbBots(dt);
  if (F.t <= 0 && !matchOver) {
    matchOver = true; endTimer = 2.5; const [a, b] = F.score;
    result = { win: a === b ? -1 : a > b ? 0 : 1, score: [a, b] };
    banner(result.win === -1 ? '¡Empate!' : `¡Gana el equipo ${TEAM_N[result.win]}!`, 3, result.win === player.team ? 'rqb' : '', `${a} a ${b}`);
  }
}
const _ax = V3();
function fbGoal(team) {
  const F = fut; F.score[team]++; F.reset = 2.6; F.vs *= 0.2; F.vu *= 0.2;
  const sc = F.last && F.last.team === team ? F.last : null;
  if (sc) sc.score++;
  const w = F.A.w(F.s, F.u);
  for (let k = 0; k < 4; k++) GX.fx.sparks(V3(w.x, F.y + 1 + k, w.z), 40, k % 2 ? TEAM_HEX[team] : 0xffffff, 8, 0.14, 3, 1.2);
  GX.fx.ring(V3(w.x, F.A.y + 0.3, w.z), 6, TEAM_HEX[team], 0.9, true);
  banner('¡GOOOL!', 2.4, team === player.team ? 'rqb' : 'rsb', `${sc ? (sc.isPlayer ? 'Hiciste un gol' : `Gol de ${sc.name}`) : 'Gol en contra'} · Rojo ${F.score[0]} – ${F.score[1]} Azul`);
  feed(`Gol del equipo <b style="color:${TEAM_CSS[team]}">${TEAM_N[team]}</b>${sc ? ` · ${esc(dispName(sc))}` : ''}`, sc && sc.isPlayer, true);
  if (sc && sc.isPlayer) { stats.outs++; ecoGain(40); }
  [523, 659, 784, 1046].forEach((f, i) => sTone(f, 0.25, 0.06, 'triangle', null, i * 0.08));
}
function fbBots(dt) {
  const F = fut, A = F.A;
  F.chT -= dt;
  if (F.chT <= 0) {
    F.chT = 0.3;
    for (const t of [0, 1]) F.chasers[t] = everyone.filter((c) => real(c) && c.team === t && !c.isPlayer && !c.fbKeeper).sort((a, b) => { const qa = fbLocal(a), qb = fbLocal(b); return Math.hypot(qa.s - F.s, qa.u - F.u) - Math.hypot(qb.s - F.s, qb.u - F.u); }).slice(0, 2);
  }
  if (F.reset > 0) return;
  for (const b of bots) {
    if (!b.alive || b.team === undefined || !b.ai) continue;
    const ai = b.ai, sd = fbSide(b), q = fbLocal(b), ds = F.s - q.s, du = F.u - q.u, d = Math.hypot(ds, du);
    const near = Math.abs(F.s - -sd * FB_GL) < 13 && Math.abs(F.u) < 14;
    let ts, tu, chase = F.chasers[b.team].includes(b) || (b.fbKeeper && near);
    if (chase) {
      const gs = sd * (FB_GL + 1), gu = clamp(-F.u * 0.4, -FB_GW + 1.2, FB_GW - 1.2), ks = gs - F.s, ku = gu - F.u, kl = Math.hypot(ks, ku) || 1, ns = ks / kl, nu = ku / kl;
      const behind = (ds * ns + du * nu) / (d || 1);
      if (d < F.R + 1.5 && behind > 0.25) {
        const far = kl > 24, ang = rand(-0.16, 0.16), cs = Math.cos(ang), sn = Math.sin(ang);
        fbKick(b, ns * cs - nu * sn, ns * sn + nu * cs, far ? rand(16, 21) : rand(22, 28), far ? rand(2, 5) : rand(1, 7));
      }
      if (behind > 0.25 || d > 6) { ts = F.s - ns * (F.R + 0.8); tu = F.u - nu * (F.R + 0.8); }
      else { const side = du * ns - ds * nu > 0 ? -1 : 1; ts = F.s - ns * (F.R + 2) + -nu * side * (F.R + 1.6); tu = F.u - nu * (F.R + 2) + ns * side * (F.R + 1.6); }
      ai.sprint = true;
    } else if (b.fbKeeper) { ts = -sd * (FB_GL - 1.4); tu = clamp(F.u * 0.6, -FB_GW + 0.8, FB_GW - 0.8); ai.sprint = Math.abs(tu - q.u) > 1.5; }
    else { const [s0, u0] = FB_SLOTS[b.fbSlot]; ts = clamp(s0 * sd * 0.55 + F.s * 0.45, -FB_GL + 3, FB_GL - 3); tu = clamp(u0 * sd + F.u * 0.25, -FB_SIDE + 1, FB_SIDE - 1); ai.sprint = Math.hypot(ts - q.s, tu - q.u) > 8; }
    const w = A.w(ts, tu);
    if (Math.hypot(ts - q.s, tu - q.u) > 0.6) goalTo(ai, w.x, w.z, A.y, 'move', null, 1); else { ai.goal = null; b.yaw += angDiff(b.yaw, Math.atan2(A.w(F.s, F.u).x - b.pos.x, A.w(F.s, F.u).z - b.pos.z)) * 0.2; }
  }
}
function thinkFutbol(b) { if (Math.random() < 0.02) botUse(b, 'turbo'); }

/* ---------- Escapá de los Gigantes ---------- */
let gig = null;
const NATURE = { name: 'la isla', isPlayer: false, yaw: 0, alive: false, pos: V3(), inv: [] };
function setupGigantes() {
  gig = { t: V.dur || 300, next: 14, n: 0, sp: 8.2, tick: 0 };
  scatterOrbsCoins(0, 160); placeSpecials();
  for (const c of everyone) { if (!real(c)) continue; const P = pick(POIS.filter((q) => !q.island)); const q = randomLand(P.x, P.z, (P.r || 20) + 30); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); c.score = 0; }
  yaw = player.yaw; pitch = -0.15; camDist = 4.4; bigMap = false; $('mapbox').classList.remove('big');
  banner('Escapá de los Gigantes', 4, '', 'En 14 segundos aparecen los Gigantes de Libros: si te atrapan, quedás afuera');
  feed('Abrí cofres para conseguir objetos: Burbuja, Capa, Turbo, Teletransporte… · cada 25 s aparece otro gigante', true);
}
function spawnArenaGiant() {
  const alive = everyone.filter((c) => c.alive && real(c));
  if (!alive.length) return;
  let q = null;
  for (let k = 0; k < 20 && !q; k++) { const P = pick(POIS.filter((o) => !o.island)), t = randomLand(P.x, P.z, (P.r || 20) + 25); if (!player.alive || Math.hypot(t.x - player.pos.x, t.z - player.pos.z) > 55 || k > 15) q = t; }
  const y = terrainH(q.x, q.z), g = GX.makeBookEgg(); g.position.set(q.x, y, q.z);
  addProp({ type: 'bookegg', x: q.x, y, z: q.z, life: 1e9, hatch: 3, mesh: g, owner: NATURE, arenaSp: gig.sp });
  gig.n++; GX.fx.ring(V3(q.x, y + 0.3, q.z), 10, 0xff5cf0, 1, true);
  feed(`Apareció un huevo de Gigante cerca de <b>${esc(nearestPOIName(q.x, q.z))}</b>`, true, true);
}
function nearestPOIName(x, z) { let b = null, bd = 1e9; for (const P of POIS) { const d = Math.hypot(P.x - x, P.z - z); if (d < bd) { bd = d; b = P; } } return b ? b.n : 'la isla'; }
function updateGigantes(dt) {
  gig.t -= dt; gig.next -= dt; gig.tick += dt;
  if (gig.next <= 0 && gig.t > 10) { const live = gprops.filter((P) => (P.type === 'bookgiant' || P.type === 'bookegg') && P.owner === NATURE && P.life > 0 && !P.done).length; if (live < 12) { spawnArenaGiant(); if (gig.n === 1) spawnArenaGiant(); } gig.next = 25; gig.sp = Math.min(9.8, gig.sp + 0.15); }
  if (gig.tick >= 1) { gig.tick -= 1; for (const c of everyone) if (c.alive && real(c)) { c.score++; if (c.isPlayer && c.score % 30 === 0) ecoGain(10); } }
  if (matchOver) return;
  const n = aliveCount();
  if (n <= 1 || gig.t <= 0) {
    matchOver = true; endTimer = 2.5; result = { win: player.alive, place: player.alive ? 1 : player.place, survivors: n };
    banner(player.alive ? (n > 1 ? '¡Aguantaste los 5 minutos!' : '¡Sos el último en pie!') : 'Fin de los Gigantes', 3, player.alive ? 'rqb' : '');
  }
}
function thinkGigantes(b) {
  const ai = b.ai;
  grabNear(b);
  let G = null, gd = 40;
  for (const P of gprops) if (P.type === 'bookgiant' && !P.done && P.life > 0) { const d = Math.hypot(P.x - b.pos.x, P.z - b.pos.z); if (d < gd) { gd = d; G = P; } }
  if (G) {
    const dx = b.pos.x - G.x, dz = b.pos.z - G.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx) + rand(-0.5, 0.5);
    goalTo(ai, b.pos.x + Math.cos(a) * 30, b.pos.z + Math.sin(a) * 30, undefined, 'move', null, 1.6); ai.sprint = true;
    if (d < 14 && Math.random() < 0.3) botUse(b, 'escudo') || botUse(b, 'teletransporte') || botUse(b, 'turbo') || botUse(b, 'capa') || botUse(b, 'jetpack') || botUse(b, 'alas') || botUse(b, 'trampolin') || botUse(b, 'senuelo');
    return;
  }
  if (ai.goalType === 'chest' && ai.goalRef && ai.goalRef.open) ai.goal = null;
  if (!ai.goal || ai.arrived || time > ai.goalExp) {
    const ch = b.inv.filter(Boolean).length < 4 ? claimChest(b, 120) : null;
    if (ch) goalTo(ai, ch.x, ch.z, ch.y, 'chest', ch, 25);
    else { const P = pick(POIS.filter((q) => !q.island)), q = randomLand(P.x, P.z, P.r || 20); goalTo(ai, q.x, q.z, undefined, 'move', null, rand(8, 15)); }
  }
  ai.sprint = ai.goalType === 'chest' || Math.random() < 0.4;
}
/* los bots se reparten los cofres: cada uno reserva el suyo por un rato */
function claimChest(b, maxD, inZone) {
  let best = null, bd = maxD;
  for (const ch of chests) {
    if (ch.open || ch.falling || ch.locked || ch.kind === 'supply' && ch.falling) continue;
    if (ch.claim && ch.claim !== b && ch.claimT > time && ch.claim.alive) continue;
    const d = Math.hypot(ch.x - b.pos.x, ch.z - b.pos.z) - (ch.tier >= 5 ? 120 : ch.tier * 10);
    if (d < bd && (!inZone || inZone(ch))) { bd = d; best = ch; }
  }
  if (best) { best.claim = b; best.claimT = time + 14; }
  return best;
}

/* ---------- Cazadores de Cofres ---------- */
let caza = null;
const CAZA_PTS = [1, 2, 3, 5, 8, 12, 15];
function setupCazaCofres() {
  caza = { t: V.dur || 240, opened: 0 };
  scatterOrbsCoins(0, 120); placeSpecials();
  for (const c of everyone) { if (!real(c)) continue; const P = pick(POIS.filter((q) => !q.island)); const q = randomLand(P.x, P.z, (P.r || 20) + 20); placeOnGround(c, q.x, q.z); c.yaw = rand(0, 6.28); c.score = 0; }
  yaw = player.yaw; pitch = -0.15; camDist = 4.4; bigMap = false; $('mapbox').classList.remove('big');
  banner('Cazadores de Cofres', 4, '', 'Abrí todos los cofres que puedas: cuanto más raro, más puntos');
  feed('Común 1 · raro 3 · épico 5 · legendario 8 · los cofres se vuelven a cerrar a los 40 s', true);
}
function cazaOpened(ch, c) {
  const pts = CAZA_PTS[Math.min(6, ch.tier)] || 1;
  c.score += pts; caza.opened++; ch.reT = time + 40;
  if (c.isPlayer) banner(`+${pts}`, 0.9, ch.tier >= 3 ? 'rqb' : '');
}
function updateCazaCofres(dt) {
  caza.t -= dt;
  for (const ch of chests) if (ch.open && ch.reT && time > ch.reT && ch.tier < 5) {
    ch.open = false; ch.reT = 0; ch.openT = 0; ch.pivot.rotation.x = 0; ch.glow.visible = true; if (ch.glow.userData.beam) ch.glow.userData.beam.visible = true;
    if (player && Math.hypot(player.pos.x - ch.x, player.pos.z - ch.z) < 60) GX.fx.sparks(V3(ch.x, ch.y + 0.8, ch.z), 14, CHEST_T[ch.tier].glow, 2.5, 0.1, 2, 0.6);
  }
  if (caza.t <= 0 && !matchOver) { matchOver = true; endTimer = 1.5; result = { place: placeOf(player) }; banner('¡Tiempo!', 2); }
}
function thinkCazaCofres(b) {
  const ai = b.ai;
  grabNear(b);
  if (ai.goalType === 'chest' && ai.goalRef && ai.goalRef.open) ai.goal = null;
  if (!ai.goal || ai.arrived || time > ai.goalExp) {
    const ch = claimChest(b, 260);
    if (ch) goalTo(ai, ch.x, ch.z, ch.y, 'chest', ch, 30);
    else { const q = landPoint(0, false); goalTo(ai, q.x, q.z, undefined, 'move', null, 10); }
  }
  ai.sprint = true;
  if (ai.goal && Math.hypot(ai.goal.x - b.pos.x, ai.goal.z - b.pos.z) > 60 && Math.random() < 0.06) botUse(b, 'turbo') || botUse(b, 'patineta') || botUse(b, 'alas') || botUse(b, 'jetpack') || botUse(b, 'botas');
}

/* ---------- registro de los motores nuevos (HUD, fin, premio) ---------- */
const pl = (r, p) => r.place || placeOf(p);
const teamEnd = (p, r) => ({ title: r.win === -1 ? '¡Empate!' : r.win === p.team ? `¡Ganó tu equipo ${TEAM_N[p.team]}!` : `Ganó el equipo ${TEAM_N[r.win]}` });
const teamReward = (p, r, extra) => { const w = r.win === p.team, dr = r.win === -1; return { base: (w ? 320 : dr ? 180 : 110) + extra, why: w ? 'Ganó tu equipo' : dr ? 'Empate' : 'Perdió tu equipo' }; };
const teamBadge = (p, sub) => `<div class="role" style="background:${TEAM_CSS[p.team]}">${TEAM_SYMBOL[p.team]} EQUIPO ${TEAM_N[p.team].toUpperCase()}</div><div class="vsub">${sub}</div>`;
const ENG = {
  luzroja: {
    update: updateLuzRoja, think: thinkLuzRoja, board: true,
    bval: (c) => (c.finishT ? `${c.place}º` : `${c.score} m`),
    vkey: (p) => `${lr.phase}|${p.finishT ? 1 : 0}|${Math.max(0, Math.round(lr.fin + lr.L / 2 - lrProgress(p)))}`,
    vit: (p) => p.finishT ? `<div class="role hider">🏁 ¡LLEGASTE ${p.place}º!</div>` : `<div class="role ${lr.phase === 'green' ? 'hider' : lr.phase === 'count' ? '' : 'seeker'}" style="${lr.phase === 'turn' ? 'background:#e0a800' : ''}">${lr.phase === 'green' ? '🟢 LUZ VERDE · ¡CORRÉ!' : lr.phase === 'count' ? 'PREPARADOS…' : lr.phase === 'turn' ? '🟡 ¡CUIDADO!' : '🔴 LUZ ROJA · QUIETO'}</div><div class="vsub">Faltan ${Math.max(0, Math.round(lr.fin + lr.L / 2 - lrProgress(p)))} m para la meta</div>`,
    hud: (p) => [p.finishT ? `Llegaste ${p.place}º` : `Puesto ${placeOf(p)}º`, `${lr.order.length} llegaron`, lr.phase === 'count' ? `Largamos en ${Math.ceil(lr.t)}` : `Tiempo ${fmtTime(lr.time)} · límite ${fmtTime(Math.max(0, lr.dur - lr.time))} · llegan 15`],
    reward: (p, r) => { const q = pl(r, p); return { base: p.finishT ? (q === 1 ? 400 : q <= 3 ? 280 : 180) : 60 + Math.round(Math.min(120, p.score) * 0.6), why: p.finishT ? `Llegaste ${q}º` : `Puesto ${q}º` }; },
    end: (p, r) => ({ title: p.finishT ? `¡Llegaste ${p.place}º!` : `Puesto ${pl(r, p)}º`, sub: p.finishT ? `Tardaste ${fmtTime(p.finishT)} y volviste a la largada ${p.lrBack || 0} ${p.lrBack === 1 ? 'vez' : 'veces'}.` : `Avanzaste ${p.score} metros.` }),
    tiles: (p, r) => [['Puesto', p.finishT ? p.place : pl(r, p)], ['Metros', p.finishT ? '🏁' : p.score], ['A la largada', p.lrBack || 0], ['Tiempo', p.finishT ? fmtTime(p.finishT) : '—']],
  },
  pintura: {
    update: updatePintura, think: thinkPintura, team: true,
    hold: (p) => sprayPaint(p, yaw), click: (p) => sprayPaint(p, yaw),
    vkey: (p) => `${p.team}|${Math.floor(pctOf(p.team))}|${p.score}`,
    vit: (p) => teamBadge(p, `Tu equipo pintó ${pctOf(p.team)}% · vos: ${p.score} manchas · clic: chorro`),
    hud: () => [`Rojo ${pctOf(0)}%`, `Azul ${pctOf(1)}%`, `Quedan ${fmtTime(Math.max(0, pnt.t))} · gana el que pinta más`],
    map: (x) => { x.globalAlpha = 0.75; x.drawImage(pnt.cv, 0, 0); x.globalAlpha = 1; },
    reward: (p, r) => teamReward(p, r, Math.min(120, Math.round(p.score * 0.4))),
    end: (p, r) => ({ ...teamEnd(p, r), sub: `Rojo ${r.pct[0]}% · Azul ${r.pct[1]}%. Vos pintaste ${p.score} manchas.` }),
    tiles: (p, r) => [['Equipo', TEAM_N[p.team]], ['Manchas', p.score], ['Rojo', r.pct[0] + '%'], ['Azul', r.pct[1] + '%']],
  },
  futbol: {
    update: updateFutbol, think: thinkFutbol, team: true,
    click: (p) => fbPlayerKick(p),
    vkey: (p) => `${p.team}|${p.score}`,
    vit: (p) => teamBadge(p, `Atacás hacia ${p.team === 0 ? 'el arco del fondo' : 'el arco de la isla'} · clic cerca de la pelota: patear (mirá para arriba para levantarla)${p.score ? ` · goles: ${p.score}` : ''}`),
    hud: () => [`Rojo ${fut.score[0]}`, `Azul ${fut.score[1]}`, `Quedan ${fmtTime(Math.max(0, fut.t))}${fut.reset > 0 ? ' · ¡gol!' : ''}`],
    reward: (p, r) => teamReward(p, r, p.score * 40 + stats.tags * 2),
    end: (p, r) => ({ ...teamEnd(p, r), sub: `Resultado: ${r.score[0]} a ${r.score[1]}. ${p.score ? `Hiciste ${p.score} gol${p.score > 1 ? 'es' : ''}.` : 'Esta vez no hiciste goles.'}` }),
    tiles: (p, r) => [['Equipo', TEAM_N[p.team]], ['Goles', p.score], ['Patadas', stats.tags], ['Resultado', `${r.score[0]}-${r.score[1]}`]],
  },
  gigantes: {
    update: updateGigantes, think: thinkGigantes, board: true,
    bval: (c) => fmtTime(c.score),
    vkey: (p) => `${p.alive ? 1 : 0}|${Math.floor(p.score / 5)}`,
    vit: (p) => `<div class="vlab">AGUANTASTE</div><div class="big">${fmtTime(p.score)}</div><div class="vsub">Si un Gigante de Libros te atrapa, quedás afuera</div>`,
    hud: (p) => [`Vivos ${aliveCount()}`, `Gigantes ${gprops.filter((P) => P.type === 'bookgiant' && P.owner === NATURE && !P.done).length}`, `Quedan ${fmtTime(Math.max(0, gig.t))} · otro gigante en ${Math.max(0, Math.ceil(gig.next))} s`],
    map: () => {},
    reward: (p) => { const q = p.alive ? 1 : p.place || 99; return { base: p.alive ? 380 : q <= 5 ? 220 : q <= 10 ? 150 : q <= 25 ? 90 : 50, why: p.alive ? 'Sobreviviste' : `Puesto #${q}` }; },
    end: (p, r) => ({ title: p.alive ? '¡Escapaste de los Gigantes!' : `Te atrapó un Gigante · puesto #${p.place}`, sub: p.alive ? (r.survivors > 1 ? `Aguantaste los 5 minutos junto con ${r.survivors - 1} más.` : 'Fuiste el último en pie.') : `Aguantaste ${fmtTime(p.score)}.` }),
    tiles: (p) => [['Puesto', p.alive ? 1 : p.place], ['Aguantaste', fmtTime(p.score)], ['Objetos', stats.gadgets], ['Cofres', stats.chests]],
  },
  cazacofres: {
    update: updateCazaCofres, think: thinkCazaCofres, board: true,
    bval: (c) => `${c.score} pts`,
    vkey: (p) => `${p.score}`,
    vit: (p) => `<div class="vlab">PUNTOS DE COFRES</div><div class="big gold">${p.score}</div><div class="vsub">Común 1 · raro 3 · épico 5 · legendario 8</div>`,
    hud: (p) => [`Puesto ${placeOf(p)}º`, `${p.score} pts`, `Quedan ${fmtTime(Math.max(0, caza.t))} · se abrieron ${caza.opened} cofres`],
    map: (x) => { for (const ch of chests) if (!ch.open && ch.tier < 5) { x.fillStyle = CHEST_T[ch.tier].c; x.fillRect(w2m(ch.x) - 1.5, w2m(ch.z) - 1.5, 3, 3); } },
    reward: (p, r) => { const q = pl(r, p); return { base: (q === 1 ? 380 : q <= 3 ? 260 : q <= 10 ? 160 : 70) + Math.min(80, p.score * 2), why: `Puesto ${q}º` }; },
    end: (p, r) => ({ title: pl(r, p) === 1 ? '¡Sos el mejor cazador de cofres!' : `Puesto ${pl(r, p)}º`, sub: `Sumaste ${p.score} puntos abriendo cofres.` }),
    tiles: (p, r) => [['Puntos', p.score], ['Puesto', pl(r, p)], ['Cofres', stats.chests], ['Objetos', stats.gadgets]],
  },
};

function clearChars() { for (const c of new Set([...everyone, ...clones, ...decoys])) { if (c.h.root.parent) c.h.root.parent.remove(c.h.root); if (c.shieldMesh) c.shieldMesh.material.dispose(); GX.disposeHumanoid(c.h); } everyone = []; bots = []; clones = []; decoys = []; }
function startMatch(m = variant) {
  const VA = VARIANT_BY[m] || VARIANT_BY[mode] || VARIANT_BY.br;
  variant = VA.k; V = VA.o || {}; m = VA.base;
  G_MUL = V.grav || 1; SIZE_K = V.size || 1;
  const reuseBackdrop = Boolean(doble) && m === 'doble';
  clearDoble();
  mode = m;
  const kind = V.world || (m === 'carrera' ? (raceTrack === 'ciudad' ? 'ciudad' : 'isla') : MODES[m].world);
  if ((!reuseBackdrop && worldUsed) || builtKind !== kind) buildWorld(kind);
  worldUsed = true;
  removeLobbyAvatar();
  clearChars();
  time = 0; feedItems = []; renderFeed();
  stats = { tags: 0, outs: 0, coins: 0, chests: 0, ecos: 0, gadgets: 0, builds: 0, bonus: 0, whistles: 0, unlocked: [], picksGot: [] };
  $('rewards').replaceChildren();
  if (cong) for (const o of [...cong.balls.map((B) => B.mesh), ...cong.shields.map((S) => S.g)]) if (o.parent) o.parent.remove(o);
  $('charge').hidden = true; document.querySelector('.te').innerHTML = 'Abrir<br>tomar';
  ecoE = 0; endTimer = -1; result = null; matchOver = false; landedAnnounced = false; aliveAnnounced = {}; spectating = null;
  clearLavaExtras(); clearGadgetProps(); clearShots(); altSound(false); for (const k of ['alt', 'blind', 'off', 'dark']) GX.setScreenFx(k, 0);
  if (lr && lr.guard) GX.disposeHumanoid(lr.guard);
  storm = null; blimp = null; race = null; hs = null; lava = null; tesoro = null; corona = null; cong = null; papa = null; flag = null; stars = null; lr = null; pnt = null; fut = null; gig = null; caza = null; lavaY = -99; timeScale = 1; slowT = 0; mythic = null; granPillar = null;
  blimpMesh.visible = false; GX.setLava(false); GX.setHeat(0);
  player = makeChar({ name: 'Vos', isPlayer: true, avatar: SHOP.equipped() });
  const NB = m === 'doble' ? 0 : Math.min(N_BOTS, V.bots ?? ENG_BOTS[m] ?? N_BOTS);
  for (let i = 0; i < NB; i++) { const pers = PERS[PERS_ORDER[i % PERS_ORDER.length]]; const b = makeChar({ name: NAMES[i], pers }); b.ai = newAI(pers); bots.push(b); }
  setNight(!!V.night);
  ({ doble: setupDoble, br: setupBR, esc: setupEsc, carrera: setupRace, tesoro: setupTreasure, lava: setupLava, corona: setupCorona, congelados: setupCongelados, papa: setupPapa, bandera: setupBandera, estrellas: setupEstrellas, luzroja: setupLuzRoja, pintura: setupPintura, futbol: setupFutbol, gigantes: setupGigantes, cazacofres: setupCazaCofres })[m]();
  applyVariant();
  GX.setGrade(ENG[m] ? ENG[m].grade : m); document.body.dataset.mode = m;
  if (TOUCH) { touchReset(); document.querySelector('.tg').textContent = m === 'doble' ? 'Reiniciar' : 'Eco'; $('touch').hidden = false; }
  state = 'playing'; paused = false;
  $('menu').hidden = true; $('shop').hidden = true; $('end').hidden = true; $('pause').hidden = true; $('hud').hidden = false;
  $('hud').dataset.mode = m;
  lastVitals = ''; lastPrompt = ''; lastEcoShown = -1; lastBoard = ''; lastClue = '-'; $('clue').hidden = true;
  promptEl.textContent = '';
  renderSlots(); renderMats();
  if (m !== 'doble') SHOP.countGame();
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
  else if (mode === 'corona') { const pl = r.place || placeOf(p); base = (pl === 1 ? 380 : pl <= 3 ? 260 : pl <= 10 ? 160 : 70) + Math.min(80, p.score); why = `Puesto ${pl}º`; }
  else if (mode === 'papa') { const pl = p.alive ? 1 : p.place || 99; base = pl === 1 ? 400 : pl <= 5 ? 240 : pl <= 10 ? 160 : pl <= 25 ? 100 : 50; base += stats.tags * 5; why = p.alive ? 'Último en pie' : `Puesto #${pl}`; }
  else if (mode === 'bandera') { const w = r.win === p.team, dr = r.win === -1; base = (w ? 320 : dr ? 180 : 110) + stats.tags * 12 + stats.outs * 40; why = w ? 'Ganó tu equipo' : dr ? 'Empate' : 'Perdió tu equipo'; }
  else if (mode === 'estrellas') { const pl = r.place || placeOf(p); base = (pl === 1 ? 380 : pl <= 3 ? 260 : pl <= 10 ? 160 : 70) + Math.min(80, p.score); why = `Puesto ${pl}º`; }
  else if (mode === 'congelados') { const w = r.win === p.team, dr = r.win === -1; base = (w ? 320 : dr ? 180 : 110) + stats.tags * 12 + stats.outs * 15; why = w ? 'Ganó tu equipo' : dr ? 'Empate' : 'Perdió tu equipo'; }
  else if (ENG[mode]) ({ base, why } = ENG[mode].reward(p, r));
  else { const pl = p.alive ? 1 : p.place || 99; base = p.alive ? 380 : pl <= 5 ? 220 : pl <= 10 ? 150 : pl <= 25 ? 90 : 50; why = p.alive ? 'Sobreviviste' : `Puesto #${pl}`; }
  /* economía más dura: las skins cuestan más y se gana menos por partida */
  base = Math.round(base * 0.5); const coins = Math.round(stats.coins * 0.4), bonus = Math.round(stats.bonus * 0.5);
  const total = base + coins + bonus;
  return { base, coins, bonus, total, why };
}
function showEnd() {
  state = 'over'; $('touch').hidden = true; if (TOUCH) touchReset();
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* nada */ }
  const p = player, r = result || {};
  let title = '', sub = '';
  if (doble) { title = '¡Misión completa!'; sub = esc(doble.mission.name) + ' · Completaste los dos tramos con tu Eco.'; }
  else if (mode === 'br') { title = p.alive ? '¡Último en brillar!' : `Te apagaste · puesto #${r.place || '?'}`; sub = p.alive ? `Brillaste más que ${bots.length} Ecos y que la tormenta.` : r.why === 'storm' ? 'La tormenta te dejó sin luz.' : r.why === 'dark' ? 'Se te terminó la luz: juntá orbes seguido.' : `${esc(r.by || 'Un rival')} te robó la última luz.`; }
  else if (mode === 'esc') { const won = p.role === 'hider'; title = won ? '¡Nadie te encontró!' : r.seekersWin ? '¡Encontraron a todos!' : `Ganaron los ${r.left} escondidos`; sub = won ? 'Ganaste el escondite.' : p.score ? `Encontraste a ${p.score} jugador${p.score === 1 ? '' : 'es'}.` : 'Esta vez no encontraste a nadie.'; }
  else if (mode === 'carrera') { title = p.finishT ? `¡Llegaste ${p.place}º!` : `Puesto ${r.place}º`; sub = p.finishT ? `Tu tiempo: ${fmtTime(p.finishT)}.${race.newRecord ? ' ¡Nuevo récord! La próxima corrés contra este fantasma.' : ''}` : `Pasaste ${p.ring - 1} de ${race.rings.length - 1} aros.`; }
  else if (mode === 'tesoro') { title = r.place === 1 ? '¡El mayor tesoro es tuyo!' : `Puesto ${r.place}º`; sub = `Juntaste ${p.score} monedas.`; }
  else if (mode === 'corona') { title = r.place === 1 ? '¡La corona es tuya!' : `Puesto ${r.place}º`; sub = `Estuviste ${p.score} segundos adentro de los círculos.`; }
  else if (mode === 'papa') { title = p.alive ? '¡Ganaste la Papa Caliente!' : `Te quemaste con la papa · puesto #${p.place}`; sub = p.alive ? 'Fuiste el último sin papa.' : `Aguantaste ${papa ? papa.round : 0} rondas.`; }
  else if (mode === 'bandera') { title = r.win === -1 ? '¡Empate!' : r.win === p.team ? `¡Ganó tu equipo ${TEAM_N[p.team]}!` : `Ganó el equipo ${TEAM_N[r.win]}`; sub = `Resultado: ${r.score[0]} a ${r.score[1]}. Trajiste ${stats.outs} bandera${stats.outs === 1 ? '' : 's'} y frenaste a ${stats.tags}.`; }
  else if (mode === 'estrellas') { title = r.place === 1 ? '¡Juntaste más estrellas que nadie!' : `Puesto ${r.place}º`; sub = `Terminaste con ${p.score} estrellas.`; }
  else if (mode === 'congelados') { title = r.win === -1 ? '¡Empate!' : r.win === p.team ? `¡Ganó tu equipo ${TEAM_N[p.team]}!` : `Ganó el equipo ${TEAM_N[r.win]}`; sub = `Congelaste a ${stats.tags} y salvaste a ${stats.outs}. Puntos: rojos ${r.pts ? r.pts[0] : 0}, azules ${r.pts ? r.pts[1] : 0} · quedaron libres ${r.left[0]} y ${r.left[1]}.`; }
  else if (ENG[mode]) ({ title, sub } = ENG[mode].end(p, r));
  else { title = p.alive ? '¡Sobreviviste a la lava!' : `Te alcanzó la lava · puesto #${p.place}`; sub = p.alive ? (r.survivors > 1 ? `Junto con ${r.survivors - 1} más.` : 'Fuiste el último en pie.') : 'La próxima, buscá altura antes.'; }
  const R = doble ? { total: 0 } : reward();
  if (!doble) {
    SHOP.addCoins(R.total);
    const place = mode === 'esc' ? (p.role === 'hider' ? 1 : 50) : mode === 'congelados' || mode === 'bandera' || (ENG[mode] && ENG[mode].team) ? (r.win === p.team ? 1 : 50) : mode === 'br' || mode === 'lava' || mode === 'papa' || mode === 'gigantes' ? (p.alive ? 1 : p.place || r.place) : r.place || placeOf(p);
    R.missions = SHOP.missionProgress({ mode, chests: stats.chests, gadgets: stats.gadgets, coins: stats.coins, tags: stats.tags + (mode === 'esc' ? p.score : 0), builds: stats.builds, place, win: place === 1 });
    cloudMatch({ mode, place: place && place < 50 ? place : null, win: place === 1, coins: R.total, mission: (R.missions || []).reduce((s, M) => s + M.r, 0), dur: Math.round(time), stats: { tags: stats.tags, chests: stats.chests, gadgets: stats.gadgets, outs: stats.outs, builds: stats.builds, score: p.score || 0 } }); }
  $('endT').textContent = title; $('endS').innerHTML = sub;
  const tiles = doble ? [['Grabación', r.recording.toFixed(1) + ' s'], ['Cruce', r.crossing.toFixed(1) + ' s'], ['Intentos', r.attempts], ['Tiempo total', fmtTime(r.duration)]]
    : mode === 'br' ? [['Luz robada', stats.tags], ['Apagaste', stats.outs], ['Cofres', stats.chests], ['Tiempo', fmtTime(time)]]
    : mode === 'esc' ? [['Rol', p.role === 'seeker' ? 'Buscador' : 'Escondido'], ['Atrapados', p.score], ['Objetos', stats.gadgets], ['Tiempo', fmtTime(time)]]
    : mode === 'carrera' ? [['Aros', p.ring - 1], ['Puesto', r.place || p.place], ['Objetos', stats.gadgets], ['Tiempo', p.finishT ? fmtTime(p.finishT) : '—']]
    : mode === 'tesoro' ? [['Monedas', p.score], ['Puesto', r.place], ['Cofres', stats.chests], ['Objetos', stats.gadgets]]
    : mode === 'corona' ? [['Puntos', p.score], ['Puesto', r.place], ['Empujones', stats.tags], ['Objetos', stats.gadgets]]
    : mode === 'papa' ? [['Puesto', p.alive ? 1 : p.place], ['Rondas', papa ? papa.round : 0], ['Pasadas', stats.tags], ['Tiempo', fmtTime(time)]]
    : mode === 'bandera' ? [['Equipo', TEAM_N[p.team]], ['Banderas', stats.outs], ['Frenaste', stats.tags], ['Resultado', `${r.score[0]}-${r.score[1]}`]]
    : mode === 'estrellas' ? [['Estrellas', p.score], ['Puesto', r.place], ['Empujones', stats.tags], ['Objetos', stats.gadgets]]
    : ENG[mode] ? ENG[mode].tiles(p, r)
    : mode === 'congelados' ? [['Equipo', TEAM_N[p.team]], ['Congelaste', stats.tags], ['Salvaste', stats.outs], ['Tiempo', fmtTime(time)]]
    : [['Altura', p.alive ? Math.round(p.pos.y - lavaY) + ' m' : '—'], ['Puesto', p.alive ? 1 : p.place], ['Objetos', stats.gadgets], ['Tiempo', fmtTime(time)]];
  $('endStats').innerHTML = tiles.map(([k, v]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('');
  /* cada premio con el color de su rareza: rojo para lo secreto, multicolor solo para lo ??? */
  const un = [...stats.unlocked.map((id) => { const a = SHOP.byId(id); return `skin ${rarSpan(a.rar, esc(a.name))}`; }), ...(stats.picksGot || []).map(([n, r]) => `pico ${rarSpan(r, esc(n))}`)];
  if (!doble) $('endEco').innerHTML = `<b class="gold">+${R.total} monedas</b> <span class="mini">${esc(R.why)}: ${R.base}${R.coins ? ` · juntadas: ${R.coins}` : ''}${R.bonus ? ` · cofres especiales: ${R.bonus}` : ''}</span>${un.length ? `<br><b>Desbloqueaste: ${un.join(', ')}</b>` : ''}<br><span class="mini">Ahora tenés <b>${SHOP.coins()}</b> monedas para la tienda.</span>`;
  else $('endEco').textContent = `${ecoCompleted.size} / ${ECO_MISSIONS.length} misiones Eco completadas`;
  if (R.missions && R.missions.length) $('endEco').innerHTML += R.missions.map((M) => `<br><b class="gold">✅ Misión cumplida: ${esc(M.t)} · +${M.r}</b>`).join('');
  $('ecoNext').hidden = !doble || ecoMissionIndex >= ECO_MISSIONS.length - 1;
  $('hud').hidden = true; $('end').hidden = false;
}
function checkEnd(dt) {
  if (mode === 'br' && !matchOver && player.alive && aliveCount() === 1) { matchOver = true; result = { win: true, place: 1 }; endTimer = 3; banner('¡Último en brillar!', 3, 'rqb'); sfxChest(4); }
  if (endTimer > 0) { endTimer -= dt; if (endTimer <= 0) showEnd(); }
}

/* ---------- lobby, tienda y vestuario ---------- */
let lobbyAv = null, lobbyId = '', previewId = '', lobbyEmote = null, lobbyFriends = [];
const FRIEND_DANCES = ['baile', 'pasito', 'robot', 'festejo', 'ola'];
function removeLobbyAvatar() { if (lobbyAv && lobbyAv.root.parent) lobbyAv.root.parent.remove(lobbyAv.root); if (lobbyAv) GX.disposeHumanoid(lobbyAv); lobbyAv = null; lobbyId = ''; }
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
  clearDoble(); setNight(false); G_MUL = 1; SIZE_K = 1; clearShots(); altSound(false); for (const k of ['alt', 'blind', 'off', 'dark']) GX.setScreenFx(k, 0); if (pasosEl) pasosEl.replaceChildren(); pasoPool.length = 0;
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
  corona: ['La Corona', 'Quedate en los círculos', 'Hay tres círculos dorados en la isla y cada minuto se mudan a lugares cercanos. Mientras estés adentro de cualquiera sumás un punto por segundo. Con clic empujás a los demás para sacarlos (sin lastimar a nadie). Gana el que más puntos tenga a los 4 minutos.'],
  congelados: ['Mancha Congelada', 'Rojos contra azules', 'Dos equipos de 50 en la ciudad. Mantené el clic 2 segundos para armar una bola de nieve y soltá para tirarla: si le pega a un rival, queda congelado 10 segundos. Para salvar a un compañero congelado, mantené clic derecho (o E) 2 segundos y tirale calor. Los escudos de nieve que hay en las calles aguantan 3 tiros. Cada congelada suma un punto: gana el equipo con más puntos a los 4 minutos, o el que congele a todo el otro equipo a la vez.'],
  papa: ['Papa Caliente', 'Nuevo · pasala antes de que se queme', 'En la ciudad hay papas calientes. Si tenés una, tocá a alguien con clic para pasársela. Cuando se termina la cuenta, el que todavía la tiene se quema y queda afuera (sin lastimarse). Cada ronda es más corta. Gana el último que queda.'],
  bandera: ['Atrapá la Bandera', 'Nuevo · rojos contra azules', 'Dos equipos de 50 en la ciudad, cada uno con su bandera. Agarrá la bandera rival y llevala hasta la zona de tu color, alrededor de tu base. Si alguien te toca mientras la llevás, la soltás. Tocá al que lleva tu bandera para recuperarla. Gana el primer equipo que hace 3 puntos.'],
  estrellas: ['Lluvia de Estrellas', 'Nuevo · juntá las que caen', 'Del cielo caen estrellas por toda la isla, y cada 30 segundos una Estrella Gigante que vale 10. Juntá todas las que puedas. Con clic empujás a los demás y se les caen algunas estrellas. Gana el que más tiene a los 4 minutos.'],
  lava: ['El Piso es Lava', 'Gana el último en pie', 'La lava sube desde el mar. Buscá los cerros, construí rampas, subite a las balsas de roca que flotan y agarrá lo que cae del cielo: jetpacks, burbujas, alas. La lava no para nunca: gana el último que queda vivo.'],
  doble: ['Modo Eco', `${ECO_MISSIONS.length} misiones con tu copia`, 'Grabá un recorrido y cooperá con tu Eco.'],
};
for (const v of VARIANTS) if (!MODE_INFO[v.base]) MODE_INFO[v.base] = [v.n, v.sub, v.d];
const MODE_LOCATIONS = { doble: 'Pabellón costero', isla: 'Isla', ciudad: 'Ciudad', lava: 'Isla volcánica', mar: 'Plataforma sobre el mar' };
const variantArt = (VA) => VA.art || modeArtPath(VA.base);
/* buscador: sin tildes ni mayúsculas */
const fold = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let modeQuery = '';
/* portadas: capturas del juego, una por modo (la carrera tiene una por pista) */
const modeArtPath = (m, track = raceTrack) => `assets/modes/juego-${m === 'carrera' ? `carrera-${track}` : m}.webp`;
function preloadModeArt() {
  const seen = new Set();
  for (const VA of VARIANTS) { const src = variantArt(VA); if (!seen.has(src)) { seen.add(src); new Image().src = src; } }
  for (const track of ['isla', 'ciudad']) new Image().src = modeArtPath('carrera', track);
}
function renderModePreview() {
  const VA = variantInfo(), O = VA.o || {}, name = VA.n, description = VA.d;
  const mission = mode === 'doble' ? ECO_MISSIONS[ecoMissionIndex] : null;
  const opener = mission && ECO_OPENERS[mission.id];
  $('modeTitle').textContent = name;
  $('modeDesc').textContent = opener ? (opener.kind === 'lift'
    ? 'Usá a tu Eco como escalón y alcanzá la cornisa para seguir al próximo escenario.'
    : 'Grabá el cruce por la pasarela. Subite a tu Eco para pasar al otro lado cuando la pasarela desaparezca.')
    : mission?.brief ?? description;
  const location = mode === 'doble' ? 'doble' : mode === 'luzroja' || mode === 'futbol' ? 'mar' : O.world || (mode === 'lava' ? 'lava' : mode === 'carrera' ? raceTrack : MODES[mode].world);
  const extras = [O.night && 'De noche', O.grav && 'Gravedad lunar', O.size > 1 && 'Gigantes', O.size < 1 && 'Chiquitos', O.jet && 'Volando', O.loot === 'mitico' && 'Cofres míticos'].filter(Boolean);
  const locationName = MODE_LOCATIONS[location] + (extras.length ? ' · ' + extras.join(' · ') : ''), path = mode === 'carrera' && !O.world ? modeArtPath(mode) : variantArt(VA), art = $('modeArt');
  if (art.getAttribute('src') !== path) art.src = path;
  art.alt = `Captura del juego: ${name}`;
  $('modeLocation').textContent = mission ? `Dos tramos · ${opener?.name ?? locationName}` : locationName;
}
function renderEcoMissionPicker() {
  const picker = $('ecoMission');
  picker.replaceChildren(...ECO_MISSIONS.map((mission, index) => {
    const completed = ecoCompleted.has(mission.id);
    return new Option(`${index + 1}. ${mission.name}${mission.items ? ' · con objeto' : ''}${completed ? ' ✓' : ''}`, String(index));
  }));
  picker.value = String(ecoMissionIndex);
  $('ecoProgress').textContent = `${ecoCompleted.size} / ${ECO_MISSIONS.length} completadas`;
  $('ecoMissionRow').hidden = mode !== 'doble';
}
function renderMenu() {
  $('coinN').textContent = SHOP.coins();
  const av = SHOP.byId(SHOP.wallet().eq);
  $('avName').textContent = av.name; $('avRar').textContent = SHOP.RARS[av.rar].n; $('avRar').style.color = SHOP.RARS[av.rar].c;
  { const AB = SHOP.abilityOf(av); $('avAbil').textContent = `${AB.i} ${AB.n}: ${AB.d}`; }
  const modes = $('modes');
  if (!modes.querySelector('.mode')) {
    modes.innerHTML = VARIANTS.map((v) => `<button class="mode" role="listitem" data-m="${v.k}" data-q="${esc(fold([v.n, v.sub, v.tags, MODES[v.base].n].join(' ')))}"><b>${esc(v.n)}</b><span>${esc(v.sub)}</span></button>`).join('') + '<p class="modes-empty" hidden>No hay modos con ese nombre.</p>';
    $('modeCount').textContent = `(${VARIANTS.length})`;
  }
  filterModes();
  for (const button of modes.querySelectorAll('.mode')) {
    const selected = button.dataset.m === variant;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  renderModePreview();
  renderEcoMissionPicker();
  $('missions').innerHTML = `<div class="mt" dir="auto">${esc(I18N.t('missions'))}</div>` + SHOP.missions().map((M) => `<div class="mi ${M.done ? 'ok' : ''}"><span>${M.done ? '✅' : '🎯'} ${esc(M.t)}</span><i><b style="width:${Math.round(M.p / M.n * 100)}%"></b></i><em>${M.done ? 'Listo' : `${M.p}/${M.n} · +${M.r}`}</em></div>`).join('');
  $('escRow').hidden = mode !== 'esc'; $('raceRow').hidden = mode !== 'carrera'; $('raceTrack').value = raceTrack;
  $('owned').textContent = `${SHOP.wallet().owned.length - 1} / ${SHOP.SHOP_COUNT}`;
}
$('modes').addEventListener('click', (e) => { const b = e.target.closest('.mode'); if (!b) return; variant = b.dataset.m; mode = VARIANT_BY[variant].base; V = VARIANT_BY[variant].o; renderMenu(); });
function filterModes() {
  const words = fold(modeQuery).split(/\s+/).filter(Boolean); let n = 0;
  for (const b of $('modes').querySelectorAll('.mode')) { const ok = words.every((w) => b.dataset.q.includes(w)); b.hidden = !ok; if (ok) n++; }
  $('modes').querySelector('.modes-empty').hidden = n > 0;
  $('modeCount').textContent = words.length ? `(${n} de ${VARIANTS.length})` : `(${VARIANTS.length})`;
}
$('modeSearch').addEventListener('input', (e) => { modeQuery = e.target.value; filterModes(); });
$('modeSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') { const b = [...$('modes').querySelectorAll('.mode')].find((x) => !x.hidden); if (b) b.click(); } });
$('raceTrack').addEventListener('change', (e) => { raceTrack = e.target.value; renderModePreview(); });
$('ecoMission').addEventListener('change', (e) => { ecoMissionIndex = Number(e.target.value); renderModePreview(); });
function setHora(k, save = true) { GX.setTimeOfDay(k); $('hora').value = GX.todName; if (save) { try { localStorage.setItem('eco-hora', GX.todName); } catch (e) { /* sin almacenamiento */ } } }
$('hora').addEventListener('change', (e) => setHora(e.target.value));
/* tienda */
let shopTab = 'tienda', shopRar = -1;
const thumbQueue = []; let thumbBusy = false;
function avatarIcon(av) { return ICONS['av:' + av.id]; }
/* miniaturas: solo se dibujan las que aparecen en pantalla (hay más de 500 skins) */
let thumbIO = null;
function watchThumbs() {
  if (!('IntersectionObserver' in window)) { queueThumbs(SHOP.AVATARS.filter((a) => document.querySelector(`.av[data-id="${a.id}"]`)).slice(0, 60)); return; }
  if (!thumbIO) thumbIO = new IntersectionObserver((ents) => { const L = []; for (const e of ents) if (e.isIntersecting) { const av = SHOP.byId(e.target.dataset.id); if (av && av.id === e.target.dataset.id) L.push(av); thumbIO.unobserve(e.target); } if (L.length) queueThumbs(L); }, { root: $('grid'), rootMargin: '300px' });
  thumbIO.disconnect();
  $('grid').querySelectorAll('.av[data-id]').forEach((el) => { if (!ICONS['av:' + el.dataset.id]) thumbIO.observe(el); });
}
function queueThumbs(list) {
  for (const av of list) if (!ICONS['av:' + av.id] && !thumbQueue.includes(av)) thumbQueue.push(av);
  if (!thumbBusy) pumpThumbs();
}
function pumpThumbs() {
  if (!thumbQueue.length || !GX.humansReady()) { thumbBusy = false; return; }
  thumbBusy = true;
  const batch = thumbQueue.splice(0, 4);
  try {
    const specs = batch.map((av) => { const H = GX.makeHumanoid(av.pal, false); if (av.pal.rainbow) rainbowize(H); H.mixer.update(0.6); H.root.remove(H.glider); H.root.remove(H.tool); H.root.remove(H.gunMount); return { key: 'av:' + av.id, obj: H.root, ry: 0.45, H }; });
    Object.assign(ICONS, GX.makeIcons(specs)); specs.forEach((sp) => sp.H && GX.disposeExtras(sp.H));
    for (const av of batch) { const img = document.querySelector(`.av[data-id="${av.id}"] img`); if (img && ICONS['av:' + av.id]) { img.src = ICONS['av:' + av.id]; img.classList.add('ok'); } }
  } catch (e) { console.warn('ECO: miniatura', e); }
  setTimeout(pumpThumbs, 30);
}
/* tienda de emotes: un personaje (tu skin) haciendo cada baile */
const EMO_FR = {}; let emoKey = '', emoQ = [], emoBusy = false, emoTick = null, emoI = 0;
function pumpEmotes() {
  if (!emoQ.length || !GX.humansReady() || $('shop').hidden || shopTab !== 'emotes') { emoBusy = false; return; }
  emoBusy = true;
  const e = emoQ.shift();
  try {
    const av = SHOP.byId(SHOP.wallet().eq), H = GX.makeHumanoid(av.pal, false);
    if (av.pal.rainbow) rainbowize(H); H.root.remove(H.glider); H.root.remove(H.tool); H.root.remove(H.gunMount);
    EMO_FR[e.id] = GX.emoteFrames(H, e.id, e.dur, 12); GX.disposeExtras(H);
    const img = document.querySelector(`.emoimg[data-e="${e.id}"]`); if (img) { img.src = EMO_FR[e.id][0]; img.classList.add('ok'); }
  } catch (err) { console.warn('ECO: emote', err); }
  setTimeout(pumpEmotes, 40);
}
function animEmotes() {
  if ($('shop').hidden || shopTab !== 'emotes') { clearInterval(emoTick); emoTick = null; return; }
  emoI++;
  document.querySelectorAll('.emoimg[data-e]').forEach((img) => { const F = EMO_FR[img.dataset.e]; if (F) img.src = F[emoI % F.length]; });
}
/* tienda de picos */
let pickQ = [], pickBusy = false;
function pumpPicks() {
  if (!pickQ.length || $('shop').hidden) { pickBusy = false; return; }
  pickBusy = true;
  const batch = pickQ.splice(0, 8);
  try {
    Object.assign(ICONS, GX.makeIcons(batch.map((pk) => ({ key: 'pk:' + pk.id, item: { kind: 'p', pick: pk }, ry: 0.25, rz: -0.55 }))));
    for (const pk of batch) { const img = document.querySelector(`.av[data-id="k:${pk.id}"] img`); if (img) { img.src = ICONS['pk:' + pk.id]; img.classList.add('ok'); } }
  } catch (err) { console.warn('ECO: pico', err); }
  setTimeout(pumpPicks, 30);
}
function renderPicks(W) {
  $('rarF').hidden = false; $('shopHead').textContent = 'Picos';
  $('rarF').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.r === shopRar));
  let list = SHOP.PICKS.slice();
  if (shopRar >= 0) list = list.filter((pk) => pk.rar === shopRar);
  list.sort((a, b) => (W.picks.includes(b.id) - W.picks.includes(a.id)) || (a.only ? 1e9 + a.rar : a.price) - (b.only ? 1e9 + b.rar : b.price));
  $('grid').innerHTML = list.map((pk) => {
    const R = SHOP.RARS[pk.rar], own = W.picks.includes(pk.id), eq = W.pick === pk.id, src = ICONS['pk:' + pk.id];
    const act = own ? (eq ? '<span class="eq">En uso</span>' : '<button class="use" data-a="eqk">Usar</button>') : pk.only ? `<span class="only">Solo sale en el cofre ${pk.only}<br>Probabilidad: ${Math.round(SHOP.DROP[pk.rar] * 100)}% por cofre</span>` : `<button class="buy" data-a="buyk" ${W.coins < pk.price ? 'disabled' : ''}><i class="coin"></i>${pk.price}</button>`;
    return `<div class="av r${pk.rar}" data-id="k:${pk.id}" style="--rc:${R.c}"><img ${src ? `src="${src}" class="ok"` : ''} alt=""><b>${esc(pk.name)}</b><span style="color:${R.c}">${esc(R.n)}</span><span class="abil">⛏️ Fuerza ×${pk.pow} · ${pk.rar ? '+' + pk.rar * 10 + '% materiales · ' : ''}${SHOP.PICK_SIZE_N[pk.rar]}</span>${act}</div>`;
  }).join('') || '<p class="empty">No hay picos de esta rareza.</p>';
  pickQ = list.filter((pk) => !ICONS['pk:' + pk.id]);
  if (!pickBusy) setTimeout(pumpPicks, 0);
}
function renderEmotes(W) {
  $('rarF').hidden = true; $('shopHead').textContent = 'Emotes';
  if (emoKey !== W.eq) { emoKey = W.eq; for (const k of Object.keys(EMO_FR)) delete EMO_FR[k]; }
  emoQ = SHOP.EMOTES.filter((e) => !EMO_FR[e.id]);
  setTimeout(() => { if (!emoBusy) pumpEmotes(); if (!emoTick) emoTick = setInterval(animEmotes, 110); }, 0);
  $('grid').innerHTML = SHOP.EMOTES.map((e) => {
    const R = SHOP.RARS[e.rar], own = W.emotes.includes(e.id), eq = W.emote === e.id;
    const act = own ? (eq ? '<span class="eq">En uso</span>' : '<button class="use" data-a="eqe">Usar</button>') : `<button class="buy" data-a="buye" ${W.coins < e.price ? 'disabled' : ''}><i class="coin"></i>${e.price}</button>`;
    const F = EMO_FR[e.id];
    return `<div class="av r${e.rar} ${previewId === 'e:' + e.id ? 'pv' : ''}" data-id="e:${e.id}" style="--rc:${R.c}"><img class="emoimg ${F ? 'ok' : ''}" data-e="${e.id}" ${F ? `src="${F[0]}"` : ''} alt=""><b>${esc(e.name)}</b><span style="color:${R.c}">${esc(R.n)}</span>${act}</div>`;
  }).join('');
}
function renderShop() {
  const W = SHOP.wallet();
  $('shopCoins').textContent = W.coins;
  $('shopTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === shopTab));
  if (shopTab === 'emotes') { renderEmotes(W); return; }
  if (shopTab === 'picos') { renderPicks(W); return; }
  $('rarF').hidden = false; $('shopHead').textContent = 'Avatares';
  let list = SHOP.AVATARS.filter((a) => (shopTab === 'tienda' ? (a.price > 0 || a.only) && !W.owned.includes(a.id) : W.owned.includes(a.id)));
  if (shopRar >= 0) list = list.filter((a) => a.rar === shopRar);
  if (shopTab === 'tienda') list.sort((a, b) => (a.only ? 1e9 + a.rar : a.price) - (b.only ? 1e9 + b.rar : b.price));
  $('shopTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === shopTab));
  $('rarF').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.r === shopRar));
  $('grid').innerHTML = list.length ? list.map((a) => {
    const R = SHOP.RARS[a.rar], own = W.owned.includes(a.id), eq = W.eq === a.id, src = avatarIcon(a);
    const AB = SHOP.abilityOf(a);
    const act = own ? (eq ? '<span class="eq">En uso</span>' : '<button class="use" data-a="eq">Usar</button>') : a.only ? `<span class="only">Solo sale en el cofre ${a.only}<br>Probabilidad: ${Math.round(SHOP.DROP[a.rar] * 100)}% por cofre</span>` : `<button class="buy" data-a="buy" ${W.coins < a.price ? 'disabled' : ''}><i class="coin"></i>${a.price}</button>`;
    return `<div class="av r${a.rar} ${previewId === a.id ? 'pv' : ''}" data-id="${a.id}" style="--rc:${R.c}"><img ${src ? `src="${src}" class="ok"` : ''} alt=""><b>${esc(a.name)}</b><span style="color:${R.c}">${esc(R.n)}</span><span class="abil" title="${esc(AB.d)}">${AB.i} ${esc(AB.n)} · ${esc(AB.d)}</span>${act}</div>`;
  }).join('') : `<p class="empty">${shopTab === 'tienda' ? '¡Ya tenés todos los avatares de esta rareza!' : 'Todavía no tenés avatares de esta rareza.'}</p>`;
  watchThumbs();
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
  if (id.startsWith('k:')) {
    const kid = id.slice(2), pk = SHOP.pickById(kid);
    if (act && act.dataset.a === 'buyk') { if (SHOP.buyPick(kid)) { sfxChest(pk.rar); initAudio(); $('shopMsg').textContent = `¡Compraste ${pk.name}! Ya lo tenés en la mano (F).`; } }
    else if (act && act.dataset.a === 'eqk') { SHOP.equipPick(kid); $('shopMsg').textContent = `Ahora usás ${pk.name}.`; }
    renderShop(); return;
  }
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
  if (doble) {
    updateDoble(dt);
    updateCamera(dt); updateHUD(dt); checkEnd(dt);
    return;
  }
  if (blimp) updateBlimp(dt);
  if (storm) updateStorm(dt);
  if (mode === 'esc' && hs) updateEsc(dt);
  else if (mode === 'carrera' && race) updateRace(dt);
  else if (mode === 'tesoro' && tesoro) updateTreasure(dt);
  else if (mode === 'lava' && lava) updateLava(dt);
  else if (mode === 'corona' && corona) updateCorona(dt);
  else if (mode === 'congelados' && cong) updateCongelados(dt);
  else if (mode === 'papa' && papa) updatePapa(dt);
  else if (mode === 'bandera' && flag) updateBandera(dt);
  else if (mode === 'estrellas' && stars) updateEstrellas(dt);
  else if (ENG[mode]) ENG[mode].update(dt);
  updatePlayer(dt);
  buildCrowdGrid();
  for (const b of bots) if (b.alive) botUpdate(b, dt);
  for (const c of clones) if (c.alive) botUpdate(c, dt);
  for (const c of decoys) if (c.alive) botUpdate(c, dt);
  const fr = Math.floor(time * 60) & 1;
  for (const c of everyone) {
    if (c.alive && c.state !== 'blimp') { physics(c, dt); timers(c, dt); if ((c.id & 1) === fr || c.isPlayer) pickups(c); }
    animChar(c, dt);
  }
  updateMythic(dt);
  updateGadgetsWorld(dt); updateSecretGadgets(dt); updateHurdles(dt); updateMoreGadgets(dt); updateBookGiants(dt); updateMoonRays(dt); updateNewItems(dt); stepSounds(dt);
  GX.M.chests.forEach((m, i) => { m.emissiveIntensity = (0.1 + Math.min(i, 4) * 0.05) * (1 + 0.7 * Math.sin(time * (4 + i))); });
  GX.M.holo.opacity = 0.42 + 0.12 * Math.sin(time * 8);
  GX.M.cloak.opacity = 0.12 + 0.05 * Math.sin(time * 5);
  for (const ch of chests) {
    const limit = ch.detailed ? 36 : 30;
    const detailed = camera.position.distanceToSquared(ch.g.position) < limit * limit;
    if (detailed !== ch.detailed) {
      const geometry = GX.chestGeos(ch.modelTier, detailed);
      ch.detailed = detailed;
      ch.base.geometry = geometry.base;
      ch.lid.geometry = geometry.lid;
    }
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
  for (const f of fields()) f.update(dt, time);
  updateHUD(dt);
  checkEnd(dt);
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
  if (!ready) return;
  if (autoQ) {
    const active = !document.hidden && (state === 'menu' || (state === 'playing' && !paused));
    const next = autoQ.sample(raw, active ? state : null);
    if (next) applyLevel(next);
  }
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
}

/* ---------- entrada ---------- */
const GAME_KEYS = new Set(['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyF', 'KeyC', 'KeyV', 'KeyG', 'KeyH', 'KeyM', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ShiftLeft', 'ShiftRight']);
addEventListener('keydown', (e) => {
  if (state !== 'playing') return;
  if (doble && e.repeat) { if (GAME_KEYS.has(e.code)) e.preventDefault(); return; }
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
  if (e.button === 2) mouseRight = true;
});
addEventListener('mouseup', (e) => { if (e.button === 0) mouseDown = false; if (e.button === 2) mouseRight = false; });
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
document.addEventListener('visibilitychange', () => {
  autoQ?.reset();
  if (document.hidden && state === 'playing') pause();
});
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
function pause() { paused = true; for (const k in keys) keys[k] = false; mouseDown = false; mouseRight = false; if (TOUCH) touchReset(); $('pause').hidden = false; }
function resume() { paused = false; $('pause').hidden = true; last = performance.now(); if (!TOUCH) requestLock(); canvas.focus(); }
function play() { if (!ready) return; if (needLogin()) { openAcct(I18N.t('needLogin')); return; } initAudio(); if (TOUCH) goFullscreen(); startMatch(variant); if (!TOUCH) requestLock(); canvas.focus(); }
$('play').addEventListener('click', play);
$('again').addEventListener('click', play);
$('ecoNext').addEventListener('click', () => {
  if (!doble || ecoMissionIndex >= ECO_MISSIONS.length - 1) return;
  ecoMissionIndex++;
  play();
});
$('toLobby').addEventListener('click', goLobby);
$('quit').addEventListener('click', () => { goLobby(); });
$('resume').addEventListener('click', resume);

function applyLevel(name) {
  GX.applyQuality(name, !!autoQ);
  for (const id of ['quality', 'quality2']) {
    const select = $(id);
    select.querySelector('[value="auto"]').textContent = autoQ ? 'Auto · ' + GX.Q.name : 'Auto';
    select.value = autoQ ? 'auto' : GX.qName;
  }
  $('qnote').textContent = autoQ ? 'La calidad se ajusta mientras jugás.' : '';
}
function setQuality(mode, save = true) {
  if (!Object.hasOwn(GX.QUALITY, mode)) mode = 'auto';
  const level = mode === 'auto' ? initialQuality(navigator, GX.renderer.capabilities) : mode;
  autoQ = mode === 'auto' ? new AutoQuality(level) : null;
  applyLevel(level);
  if (save) {
    try { localStorage.setItem('eco-quality', mode); } catch (e) { /* sin almacenamiento */ }
  }
}
for (const id of ['quality', 'quality2']) $(id).addEventListener('change', (e) => setQuality(e.target.value));

/* ---------- arranque ---------- */
(async () => {
  const bar = $('loadBar'), txt = $('loadTxt');
  await GX.init((k) => { bar.style.width = Math.round(k * 100) + '%'; txt.textContent = `${I18N.t('loading')} ${Math.round(k * 100)}%`; });
  let saved = null; try { saved = localStorage.getItem('eco-quality'); } catch (e) { saved = null; }
  setQuality(saved, false);
  buildWorld('isla');
  try {
    const specs = [{ key: 'p', item: { kind: 'p' }, ry: 0, rz: -0.6 }];
    for (const t of GKEYS) specs.push({ key: 'g:' + t, item: { kind: 'g', type: t, rar: GADGETS[t].rar }, ry: 0.5, rx: 0.3 });
    specs.push({ key: 'hand', item: { kind: 'orb' }, ry: 0, rx: 0 });
    const fig = GX.ecoFigure(); if (fig) specs.push({ key: 'eco', obj: fig, ry: 0.4 });
    Object.assign(ICONS, GX.makeIcons(specs));
  } catch (e) { console.warn('ECO: íconos no disponibles', e); }
  { let h = null; try { h = localStorage.getItem('eco-hora'); } catch (e) { h = null; } setHora(h || 'mediodia', false); }
  ready = true;
  $('loading').hidden = true; $('play').disabled = false;
  showLobbyAvatar(SHOP.wallet().eq);
  renderMenu();
  preloadModeArt();
  queueThumbs(SHOP.AVATARS.filter((a) => SHOP.owns(a.id)));
})();
requestAnimationFrame(frame);

/* gancho para pruebas automáticas */
window.__eco = {
  get doble() { return doble; },
  get ecoMissions() { return ECO_MISSIONS; },
  measure() { const I = GX.renderer.info; I.autoReset = false; I.reset(); window.__eco.frame(1 / 60); const r = { calls: I.render.calls, tris: I.render.triangles }; I.autoReset = true; return r; }, setLod: (v) => { GX.Q.lod = v; },
  get state() { return state; }, get touch() { return TOUCH; }, get touchMove() { return touchMove; }, get lobbyFriends() { return lobbyFriends; }, emote: (id) => startEmote(player, id), get player() { return player; }, get bots() { return bots; }, get everyone() { return everyone; }, get storm() { return storm; }, get time() { return time; },
  get chests() { return chests; }, get flag() { return flag; }, get loot() { return loot; }, get clones() { return clones; }, get decoys() { return decoys; }, get ready() { return ready; }, keys,
  get mode() { return mode; }, get hs() { return hs; }, get race() { return race; }, get lava() { return lava; }, get lavaY() { return lavaY; }, get rafts() { return rafts; }, get drops() { return drops; }, skyDrop, get tesoro() { return tesoro; },
  get hideSpots() { return hideSpots; }, get yards() { return yards.filter((q) => q.built); }, get bushSpots() { return bushSpots; }, get lobby() { return lobby; }, get fields() { return { coin: coinF, orb: orbF, box: boxF }; },
  start: (m) => { startMatch(m || variant); fallbackLook = true; },
  testDisguises: () => { const seen = new Set(), errs = []; for (const T of GX.TOUCH) { const key = T.kind + ':' + (T.spec && T.spec.fn); if (seen.has(key)) continue; seen.add(key); try { GX.setProp(player.h, T.kind, T.spec); } catch (e) { errs.push(key + ': ' + e.message); } } GX.setProp(player.h, null); return { n: seen.size, kinds: [...seen].join(' '), errs }; },
  get gprops() { return gprops; },
  get engs() { return { lr, pnt, fut, gig, caza, variant, V, mode, G_MUL, SIZE_K }; }, variants: () => VARIANTS.map((v) => v.k), endNow: () => { if (ENG[mode]) { matchOver = true; } }, get result() { return result; }, get matchOver() { return matchOver; },
  setRole: (r) => { escRole = r; }, setTrack: (t) => { raceTrack = t; }, ghostOf: (t) => loadGhost(t),
  step: (sec, dt = 1 / 30, draw = true) => {
    for (let t = 0; t < sec && state === 'playing'; t += dt) update(dt);
    if (!draw) return;
    GX.fx.update(dt);
    if (window.__camO) { camera.position.fromArray(window.__camO[0]); camera.lookAt(...window.__camO[1]); }
    GX.render(dt, renderTime += dt, player ? player.pos : MENU_FOCUS);
  },
  frame: (dt = 1 / 30) => { if (state === 'menu') { updateCamera(dt); updateLobby(dt); } GX.fx.update(dt); GX.render(dt, renderTime += dt, state === 'menu' && lobby ? V3(lobby.x, lobby.y, lobby.z) : player ? player.pos : MENU_FOCUS); },
  cam: (pos, look) => { window.__camO = pos ? [pos, look] : null; },
  key: (code) => onKey(code), click: () => { mouseEdge = true; },
  look: (y, p) => { yaw = y; pitch = p; },
  give: (type) => giveItem(player, makeGadget(type)), use: (i) => useGadget(player, i),
  ecoFull: () => { ecoE = 100; }, coins: (n) => SHOP.addCoins(n), shop: SHOP,
  get quality() { return { mode: autoQ ? 'auto' : GX.qName, level: GX.qName, pixelRatio: GX.renderer.getPixelRatio() }; },
  setQuality: (q) => setQuality(q), noAuto: () => { setQuality(GX.qName, false); }, hora: (k) => setHora(k, false), whistle: () => whistle(player),
  h: (x, z) => terrainH(x, z), lobbyGo: goLobby, openShop, closeShop,
  interact: () => { const f = findInteract(player); return f ? (f.ch ? { ch: f.ch.tier, x: f.ch.x, z: f.ch.z } : { L: f.L.item.type }) : null; },
  forceMythic: () => { mythicForce = true; }, get mythic() { return mythic; },
  icons: () => ICONS, showEnd: () => { result = result || {}; showEnd(); },
  aimAt: (x, y, z) => { for (let i = 0; i < 6; i++) { updateCamera(0.5); const dx = x - camPos.x, dy = y - camPos.y, dz = z - camPos.z; yaw = Math.atan2(dx, dz); pitch = Math.atan2(dy, Math.hypot(dx, dz)); } updateCamera(0.5); },
  rinfo: () => ({ ...GX.renderer.info.render }), nsolids: () => solids.length,
  get foots() { return foots; }, get REG() { return REG; }, region: (x, y, z) => regionAt(x, y, z), gh: (x, z, y) => groundHeight(x, z, y),
};


/* ---------- cuentas (Firebase): login, guardado en la nube, historial y ranking ---------- */
const GUEST_KEY = 'eco-guest-v1', FLAG_KEY = 'eco-cloud-user';
let acct = null, acctView = 'login', acctTab = 'hist', acctMail = '', acctMsg = '', acctBusy = false, acctMore = null, acctRank = null, cloudOn = false, cloudChain = Promise.resolve(), cloudSyncT = 0, delArm = false;
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } };
function cloudQueue(fn) { cloudChain = cloudChain.then(fn).catch((e) => { console.warn('nube:', e.message); }); return cloudChain; }
function refreshCoinViews() { if ($('menu') && !$('menu').hidden) renderMenu(); if ($('shopCoins')) $('shopCoins').textContent = SHOP.coins(); }
function acctChip() {
  const b = $('acctBtn'); if (!b) return;
  if (cloudMode()) { $('acctName').textContent = cloudOn && acct ? acct.profile.name || I18N.t('account') : I18N.t('login'); b.classList.toggle('on', cloudOn); return; }
  const P = localProfiles()[localUser];
  $('acctName').textContent = P ? P.name : I18N.t('login'); b.classList.toggle('on', !!P);
}
/* ---------- cuentas: para jugar hay que entrar ----------
   Con Firebase configurado se usa la cuenta en la nube. Sin Firebase (o fuera de la página oficial),
   la cuenta queda en este dispositivo: nombre + contraseña (guardada con PBKDF2, nunca en texto),
   y cada cuenta tiene su propio monedero, skins y misiones. */
const cloudMode = () => CLOUD.enabled() && CLOUD.hostOk();
const LOC_KEY = 'eco-cuentas', LOC_ON = 'eco-cuenta';
let localUser = lsGet(LOC_ON) || '';
function localProfiles() { try { return JSON.parse(lsGet(LOC_KEY)) || {}; } catch (e) { return {}; } }
const profKey = (name) => fold(name).replace(/\s+/g, ' ').trim();
const needLogin = () => (cloudMode() ? !cloudOn : !localProfiles()[localUser]);
const hexOf = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function pwHash(salt, pw) {
  if (crypto && crypto.subtle) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    return hexOf(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 120000, hash: 'SHA-256' }, k, 256));
  }
  let h = 2166136261; for (let r = 0; r < 4000; r++) for (const ch of salt + pw + r) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return 'f' + (h >>> 0).toString(16);
}
function localEnter(key, inherit) {
  localUser = key; lsSet(LOC_ON, key); SHOP.useProfile(key, inherit);
  acctChip(); refreshCoinViews(); if (ready) showLobbyAvatar(SHOP.wallet().eq);
}
async function localSignup(name, pw, pw2) {
  name = name.replace(/\s+/g, ' ').trim();
  if (!/^[\p{L}\p{N} _.-]{3,16}$/u.test(name)) throw new Error('El nombre tiene que tener de 3 a 16 letras o números.');
  if (pw.length < 4) throw new Error('La contraseña tiene que tener al menos 4 caracteres.');
  if (pw !== pw2) throw new Error('Las dos contraseñas no son iguales.');
  const P = localProfiles(), key = profKey(name);
  if (P[key]) throw new Error('Ya hay una cuenta con ese nombre en este dispositivo.');
  const first = !Object.keys(P).length, salt = hexOf(crypto.getRandomValues(new Uint8Array(16)));
  P[key] = { name, salt, hash: await pwHash(salt, pw), t: Date.now() };
  lsSet(LOC_KEY, JSON.stringify(P));
  localEnter(key, first);
  acctMsg = '';
}
async function localLogin(name, pw) {
  const P = localProfiles(), key = profKey(name), A = P[key];
  if (!A || (await pwHash(A.salt, pw)) !== A.hash) throw new Error('El nombre o la contraseña no coinciden.');
  localEnter(key, false);
  acctMsg = '';
}
function localLogout() { localUser = ''; lsSet(LOC_ON, null); SHOP.useProfile(null); acctView = 'login'; acctMsg = ''; acctChip(); refreshCoinViews(); if (ready) showLobbyAvatar(SHOP.wallet().eq); }
function renderLocalAcct(B, msg) {
  const P = localProfiles(), me = P[localUser], T = (k, v) => esc(I18N.t(k, v));
  if (me) {
    $('acctT').textContent = I18N.t('account');
    B.innerHTML = `${msg}<p class="note" dir="auto"><b>${T('hello', { n: me.name })}</b></p><p class="note">Tus monedas, skins, picos, emotes y misiones quedan guardados en tu cuenta, en este dispositivo.</p><div class="row"><button type="button" id="locPlayB">${T('play')}</button><button type="button" class="ghost" id="locOutB">${T('logout')}</button></div>`;
    return;
  }
  const names = Object.values(P).map((p) => p.name);
  if (acctView === 'signup' || !names.length) {
    $('acctT').textContent = I18N.t('signup');
    B.innerHTML = `${msg}<form id="locSignupF">${FIELD('nameI', T('name'), 'text', 'maxlength="16" minlength="3" required autocomplete="username"')}${FIELD('pwI', T('password'), 'password', 'minlength="4" required autocomplete="new-password"')}${FIELD('pw2I', T('password') + ' (2)', 'password', 'minlength="4" required autocomplete="new-password"')}<button type="submit">${T('signup')}</button></form><p class="note">La cuenta se guarda en este dispositivo y cada jugador de la casa puede tener la suya. Lo que jugaste antes como invitado pasa a la primera cuenta que se cree.</p>${names.length ? `<p class="alinks">${acctLink('login', T('login'))}</p>` : ''}`;
  } else {
    $('acctT').textContent = I18N.t('login');
    B.innerHTML = `${msg}<form id="locLoginF">${FIELD('nameI', T('name'), 'text', `required autocomplete="username" list="locNames" value="${names.length === 1 ? esc(names[0]) : ''}"`)}<datalist id="locNames">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>${FIELD('pwI', T('password'), 'password', 'required autocomplete="current-password"')}<button type="submit">${T('login')}</button></form><p class="alinks">${acctLink('signup', T('signup'))}</p>`;
  }
}
SHOP.onWalletChange(() => {
  if (!cloudOn) return;
  clearTimeout(cloudSyncT);
  cloudSyncT = setTimeout(() => cloudQueue(pushSave), 1500);
});
async function pushSave() {
  if (!cloudOn) return;
  const sent = SHOP.exportWallet();
  const coins = await CLOUD.saveWallet(sent);
  /* si mientras tanto cambiaron las monedas (terminó una partida), lo arregla el próximo guardado */
  if (coins !== sent.coins && SHOP.coins() === sent.coins) { SHOP.setCoins(coins); refreshCoinViews(); }
  if (acct) acct.profile.coins = coins;
}
function guestStore() { try { return JSON.parse(lsGet(GUEST_KEY)); } catch (e) { return null; } }
function guestKeep() { if (!guestStore()) lsSet(GUEST_KEY, JSON.stringify({ w: SHOP.exportWallet(), imp: false })); }
/* trae la cuenta; la primera vez la crea con lo que tenías en este navegador */
async function cloudBoot() {
  let me = await CLOUD.loadMe();
  if (!me.exists) {
    const g = guestStore(); const fresh = !g || g.imp;
    const w = fresh ? { coins: CLOUD.LIMITS.startCoins, owned: ['base'], eq: 'base', games: 0 } : g.w;
    await CLOUD.createProfile({ coins: w.coins, save: w, name: lsGet('eco-pending-name') });
    if (!fresh) { g.imp = true; lsSet(GUEST_KEY, JSON.stringify(g)); }
    me = await CLOUD.loadMe();
  } else if (!me.profile.name && lsGet('eco-pending-name')) {
    try { await CLOUD.setName(lsGet('eco-pending-name')); me.profile.name = lsGet('eco-pending-name'); } catch (e) { /* lo puede poner después */ }
  }
  lsSet('eco-pending-name', null);
  SHOP.replaceWallet({ ...(me.save || {}), coins: me.profile.coins });
  acct = { profile: me.profile, history: me.history, week: me.week };
  acctMore = me.history.length >= CLOUD.LIMITS.histPage ? me.history.at(-1).t : null;
  cloudOn = true; lsSet(FLAG_KEY, '1');
  acctChip(); refreshCoinViews();
  if (state !== 'playing' && ready) showLobbyAvatar(SHOP.wallet().eq);
}
function leaveCloud(msg) {
  clearTimeout(cloudSyncT);
  cloudOn = false; acct = null; acctRank = null; delArm = false; lsSet(FLAG_KEY, null);
  const g = guestStore(); SHOP.replaceWallet(g ? g.w : null);
  acctView = 'login'; acctMsg = msg;
  acctChip(); refreshCoinViews(); if (ready) showLobbyAvatar(SHOP.wallet().eq);
}
async function cloudLogout() {
  clearTimeout(cloudSyncT);
  if (cloudOn) { await cloudQueue(pushSave); }
  await CLOUD.signOut();
  leaveCloud('ok:Cerraste sesión. Lo que jugaste quedó guardado en tu cuenta.');
}
/* se llama al terminar cada partida */
function cloudMatch(ev) {
  if (!cloudOn || ev.dur < CLOUD.LIMITS.minDur) return;
  clearTimeout(cloudSyncT);
  cloudQueue(async () => {
    let r;
    try { r = await CLOUD.reportMatch(ev, SHOP.exportWallet()); } catch (e) { if (e.code !== 'unavailable' && e.code !== 'sdk') throw e; await sleepMs(3000); r = await CLOUD.reportMatch(ev, SHOP.exportWallet()); }
    SHOP.setCoins(r.coins); refreshCoinViews();
    if (acct) {
      const P = acct.profile; P.coins = r.coins; P.games += 1; P.wins += ev.win ? 1 : 0; P.earned += r.match.coins;
      P.wk = r.wk; P.wkPts = r.wkPts; acct.week = r.wk; acct.history.unshift(r.match); acct.history.length = Math.min(acct.history.length, 60); acctRank = null;
    }
  });
  cloudSyncT = setTimeout(() => cloudQueue(pushSave), 1500);
}

/* ---------- ventana de la cuenta ---------- */
const FIELD = (id, label, type, extra = '') => `<label class="af"><span>${label}</span><input id="${id}" type="${type}" ${extra}></label>`;
function acctLink(v, t) { return `<button type="button" class="alink" data-v="${v}">${t}</button>`; }
const pad2 = (n) => String(n).padStart(2, '0');
function fmtDay(t) { const d = new Date(t); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function fmtDate(ms) { const d = new Date(ms + 12 * 3600e3); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; }
function histRow(m) {
  const I = MODE_INFO[m.mode]; const team = m.mode === 'congelados' || m.mode === 'bandera';
  const res = m.win ? '<b class="gold">Ganaste</b>' : team ? 'Perdió tu equipo' : m.place ? `Puesto ${m.place}` : '—';
  return `<tr><td>${fmtDay(m.t)}</td><td>${esc(I ? I[0] : m.mode)}</td><td>${res}</td><td class="num">+${m.coins + (m.mission || 0)}</td><td class="num">${fmtTime(m.dur)}</td></tr>`;
}
const GOOGLE_BTN = '<button type="button" class="ghost gbtn" id="googleB">Entrar con Google</button>';
function renderAcct() {
  const B = $('acctBody'); if (!B) return;
  const msg = acctMsg ? `<p class="amsg ${/^ok:/.test(acctMsg) ? 'good' : ''}">${esc(acctMsg.replace(/^ok:/, ''))}</p>` : '';
  if (!cloudMode()) { renderLocalAcct(B, msg); return; }
  if (cloudOn && acct) {
    const P = acct.profile, wk = P.wk === acct.week ? P.wkPts : 0;
    $('acctT').textContent = P.name || 'Tu cuenta';
    const tabs = [['hist', 'Historial'], ['rank', 'Ranking'], ['cuenta', 'Cuenta']].map(([k, n]) => `<button data-at="${k}" class="${acctTab === k ? 'on' : ''}">${n}</button>`).join('');
    let body = '';
    if (acctTab === 'hist') {
      body = acct.history.length ? `<table class="atab"><thead><tr><th>Cuándo</th><th>Modo</th><th>Resultado</th><th class="num">Monedas</th><th class="num">Duró</th></tr></thead><tbody>${acct.history.map(histRow).join('')}</tbody></table>${acctMore ? '<button class="ghost sm" id="acctMoreB">Ver más</button>' : ''}` : '<p class="note">Todavía no jugaste con esta cuenta. Cada partida que termines aparece acá.</p>';
    } else if (acctTab === 'rank') {
      if (!acctRank) { body = '<p class="note">Cargando el ranking…</p>'; loadRank(); }
      else {
        const st = CLOUD.weekStart(acctRank.week);
        body = `<p class="note">Semana del ${fmtDate(st)} al ${fmtDate(st + 6 * 864e5)}: suma las monedas que ganás en cada partida. Se reinicia el lunes.${P.name ? '' : ' Poné un nombre en la pestaña Cuenta para aparecer.'}</p>` + (acctRank.top.length ? `<table class="atab"><tbody>${acctRank.top.map((e) => `<tr class="${e.me ? 'me' : ''}"><td class="num">${e.pos}</td><td>${esc(e.name)}</td><td class="num">${e.pts}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Nadie sumó puntos esta semana todavía.</p>');
      }
    } else {
      const g = CLOUD.isGoogle();
      body = `<form id="nameF" class="arow">${FIELD('nameI', 'Nombre en el juego', 'text', `maxlength="16" value="${esc(P.name || '')}" autocomplete="nickname"`)}<button class="sm">Guardar</button></form>
        <p class="note">Entraste con <b>${esc(CLOUD.email())}</b>${g ? ' (Google)' : ''}. El nombre se ve en el ranking; el mail no lo ve nadie.</p>
        <div class="arow"><button class="ghost sm" id="logoutB">Cerrar sesión</button><button class="ghost sm danger" id="delB">Borrar mi cuenta</button></div>
        ${delArm ? `<form id="delF" class="adel"><p class="note">Se borran tu cuenta, tus monedas, tus skins y tu historial. No se puede deshacer.</p>${g ? '' : FIELD('pwI', 'Escribí tu contraseña para confirmar', 'password', 'autocomplete="current-password" required')}<button class="sm danger">${g ? 'Confirmar con Google y borrar' : 'Borrar todo'}</button></form>` : ''}`;
    }
    B.innerHTML = `${msg}<div class="astats"><div><b>${P.games}</b><span>Partidas</span></div><div><b>${P.wins}</b><span>Victorias</span></div><div><b>${P.earned}</b><span>Monedas ganadas</span></div><div><b>${wk}</b><span>Puntos esta semana</span></div></div><div class="tabs atabs">${tabs}</div><div class="apane">${body}</div>`;
    return;
  }
  if (CLOUD.loggedIn() && !cloudOn) { $('acctT').textContent = 'Tu cuenta'; B.innerHTML = msg || '<p class="note">Conectando con tu cuenta…</p>'; return; }
  const V = {
    login: ['Entrar', `<p class="note">Con una cuenta tus monedas, skins e historial quedan guardados y podés entrar al ranking semanal. Lo que ya tenés en este navegador pasa a tu cuenta la primera vez que entrás.</p>
      ${GOOGLE_BTN}<p class="aor">o con tu mail</p>
      <form id="loginF">${FIELD('mailI', 'Mail', 'email', `autocomplete="email" required value="${esc(acctMail)}"`)}${FIELD('pwI', 'Contraseña', 'password', 'autocomplete="current-password" required')}<button>Entrar</button></form>
      <p class="alinks">${acctLink('signup', 'Crear cuenta')} · ${acctLink('forgot', 'Olvidé mi contraseña')}</p>`],
    signup: ['Crear cuenta', `${GOOGLE_BTN}<p class="aor">o con tu mail</p><form id="signupF">${FIELD('nameI', 'Nombre en el juego', 'text', 'maxlength="16" minlength="3" required autocomplete="nickname"')}${FIELD('mailI', 'Mail', 'email', `autocomplete="email" required value="${esc(acctMail)}"`)}${FIELD('pwI', 'Contraseña (8 o más, con un número)', 'password', 'autocomplete="new-password" minlength="8" required')}<button>Crear cuenta</button></form>
      <p class="note">Solo guardamos tu mail y tu nombre en el juego. El nombre se ve en el ranking; el mail no lo ve nadie.</p><p class="alinks">${acctLink('login', 'Ya tengo cuenta')}</p>`],
    forgot: ['Olvidé mi contraseña', `<p class="note">Te mandamos un mail con un link para elegir una contraseña nueva.</p><form id="forgotF">${FIELD('mailI', 'Mail', 'email', `autocomplete="email" required value="${esc(acctMail)}"`)}<button>Mandame el link</button></form><p class="alinks">${acctLink('login', 'Volver')}</p>`],
  };
  const [t, html] = V[acctView] || V.login;
  $('acctT').textContent = t; B.innerHTML = msg + html;
}
/* muestra un aviso sin redibujar la ventana, para no borrar lo que ya escribió */
function acctNote(text) {
  const B = $('acctBody'); let m = B.querySelector('.amsg');
  if (!m) { m = document.createElement('p'); m.className = 'amsg'; B.prepend(m); }
  m.className = 'amsg'; m.textContent = text;
}
async function loadRank() {
  try { acctRank = await CLOUD.rank(); } catch (e) { acctRank = { week: acct.week, top: [] }; acctMsg = e.message; }
  if (!$('acct').hidden && acctTab === 'rank') renderAcct();
}
function openAcct(msg = '') {
  acctMsg = typeof msg === 'string' ? msg : ''; delArm = false;
  $('menu').hidden = true; $('acct').hidden = false; renderAcct();
  if (CLOUD.enabled() && CLOUD.hostOk() && !cloudOn) {
    acctDo(async () => { if (await CLOUD.whenReady()) await cloudQueue(cloudBoot); });
  }
  const f = $('acct').querySelector('input'); if (f && !f.value) f.focus();
}
function closeAcct() { $('acct').hidden = true; $('menu').hidden = false; renderMenu(); }
async function acctDo(fn) {
  if (acctBusy) return; acctBusy = true; acctMsg = '';
  $('acctBody').querySelectorAll('button:not(.alink)').forEach((x) => { x.disabled = true; }); /* sin redibujar: los campos conservan lo escrito */
  try { await fn(); } catch (e) { acctMsg = e.message || 'Algo salió mal.'; }
  acctBusy = false; renderAcct();
}
async function acctEnter(login) {
  guestKeep();
  await login();
  let err = null;
  await cloudQueue(async () => { try { await cloudBoot(); } catch (e) { err = e; } });
  if (err || !cloudOn) { await CLOUD.signOut(); throw err || new Error('No se pudo cargar tu cuenta. Probá de nuevo.'); }
  acctTab = 'hist'; acctMsg = `ok:¡Hola${acct.profile.name ? ', ' + acct.profile.name : ''}! Tu progreso se guarda en tu cuenta.`;
}
$('acctBtn').addEventListener('click', () => openAcct());
$('acctClose').addEventListener('click', closeAcct);
$('acctBody').addEventListener('click', (e) => {
  const L = e.target.closest('.alink');
  if (L) { const m = $('mailI'); if (m && m.value) acctMail = m.value.trim(); acctView = L.dataset.v; acctMsg = ''; renderAcct(); return; }
  if (e.target.closest('#googleB')) { acctDo(() => acctEnter(() => CLOUD.signInGoogle())); return; }
  const T = e.target.closest('[data-at]');
  if (T) { acctTab = T.dataset.at; acctMsg = ''; delArm = false; renderAcct(); return; }
  if (e.target.id === 'acctMoreB') {
    acctDo(async () => { const h = await CLOUD.history(acctMore); acct.history.push(...h); acctMore = h.length >= CLOUD.LIMITS.histPage ? h.at(-1).t : null; });
    return;
  }
  if (e.target.id === 'logoutB') { acctDo(cloudLogout); return; }
  if (e.target.id === 'locOutB') { localLogout(); renderAcct(); return; }
  if (e.target.id === 'locPlayB') { closeAcct(); play(); return; }
  if (e.target.id === 'delB') { delArm = !delArm; acctMsg = ''; renderAcct(); }
});
$('acctBody').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = (id) => ($(id) ? $(id).value : '');
  const id = e.target.id, pw = v('pwI'), nameV = v('nameI');
  if (id === 'locLoginF') { acctDo(() => localLogin(nameV, pw)); return; }
  if (id === 'locSignupF') { acctDo(() => localSignup(nameV, pw, v('pw2I'))); return; }
  if (id === 'loginF') { acctMail = v('mailI').trim(); acctDo(() => acctEnter(() => CLOUD.signIn(acctMail, pw))); }
  else if (id === 'signupF') {
    const name = nameV.replace(/\s+/g, ' ').trim(); acctMail = v('mailI').trim();
    if (!/^[\p{L}\p{N} _.-]{3,16}$/u.test(name)) { acctNote('El nombre tiene que tener de 3 a 16 letras o números.'); return; }
    if (pw.length < 8 || !/\d/.test(pw)) { acctNote('La contraseña tiene que tener al menos 8 caracteres y un número.'); return; }
    lsSet('eco-pending-name', name);
    acctDo(() => acctEnter(() => CLOUD.signUp(acctMail, pw)));
  } else if (id === 'forgotF') {
    acctMail = v('mailI').trim(); acctDo(async () => { await CLOUD.forgot(acctMail); acctMsg = `ok:Si hay una cuenta con ${acctMail}, te llegó un mail con el link. Mirá también en correo no deseado.`; acctView = 'login'; });
  } else if (id === 'nameF') {
    const name = nameV.replace(/\s+/g, ' ').trim();
    if (!/^[\p{L}\p{N} _.-]{3,16}$/u.test(name)) { acctNote('Ese nombre no se puede usar: de 3 a 16 letras o números.'); return; }
    acctDo(async () => {
      try { await CLOUD.setName(name); } catch (er) { if (er.code === 'permission-denied') throw new Error('Ese nombre no se puede usar: de 3 a 16 letras o números, sin malas palabras.'); throw er; }
      acct.profile.name = name; acctRank = null; acctChip(); acctMsg = 'ok:Listo, ese es tu nombre.';
    });
  } else if (id === 'delF') {
    acctDo(async () => { await cloudChain; await CLOUD.deleteAccount(pw); leaveCloud('ok:Borramos tu cuenta y todos sus datos.'); });
  }
});
if (!cloudMode() && localProfiles()[localUser]) SHOP.useProfile(localUser); else if (!cloudMode()) localUser = '';
acctChip();
/* idiomas */
function fillLang() { for (const id of ['lang', 'lang2']) { const S = $(id); if (!S) continue; if (S.options.length !== I18N.LANGS.length) S.replaceChildren(...I18N.LANGS.map((c) => new Option(I18N.langLabel(c), c))); S.value = I18N.lang(); } }
for (const id of ['lang', 'lang2']) if ($(id)) $(id).addEventListener('change', (e) => { I18N.setLang(e.target.value); fillLang(); acctChip(); if (ready) renderMenu(); if (!$('acct').hidden) renderAcct(); });
fillLang();
/* si ya habías entrado en este navegador, se conecta solo (el sistema de cuentas se carga recién ahí) */
if (CLOUD.enabled() && CLOUD.hostOk() && lsGet(FLAG_KEY)) {
  CLOUD.whenReady().then((on) => (on ? cloudQueue(cloudBoot) : lsSet(FLAG_KEY, null))).catch((e) => console.warn('nube:', e.message));
}
/* gancho para pruebas */
Object.defineProperties(window.__eco, { acct: { get: () => acct }, cloudOn: { get: () => cloudOn }, cloudIdle: { value: () => cloudChain }, openAcct: { value: openAcct } });
Object.defineProperties(window.__eco, { clearSpot: { value: () => { for (let i = 0; i < 300; i++) { const q = randomLand(0, 0, 260); if (terrainH(q.x, q.z) <= 1.2) continue; placeOnGround(player, q.x, q.z); player.yaw = rand(0, 6.28); const o = V3(player.pos.x, player.pos.y + 1.4, player.pos.z), d = V3(Math.sin(player.yaw), 0, Math.cos(player.yaw)), h = castRay(o, d, 45, player, false); if (!h || !h.point) { yaw = player.yaw; return i; } } return -1; } } });
Object.defineProperties(window.__eco, { press: { value: (btn, on) => { if (btn === 2) mouseRight = on; else { mouseDown = on; if (on) mouseEdge = true; } } }, rewardToast: { value: rewardToast } });
Object.defineProperties(window.__eco, { corona: { get: () => corona }, gprops: { get: () => gprops }, cong: { get: () => cong }, landAll: { value: () => { for (const c of everyone) if (c.state !== 'ground') { let q = randomLand(c.pos.x, c.pos.z, 40); for (let i = 0; i < 30 && terrainH(q.x, q.z) <= 1.2; i++) q = randomLand(0, 0, 260); placeOnGround(c, q.x, q.z); } } } });
/* solo para las pruebas automáticas: con ?pruebas en la dirección se puede leer el estado interno */
if (new URLSearchParams(location.search).has('pruebas')) window.__ecoEval = (s) => eval(s); // eslint-disable-line no-eval
