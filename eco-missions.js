/* Cada sala comparte el mismo pabellón. Las rutas se dibujan sobre el piso. */
const station = (x, z) => ({ x, z, r: 1.45 });
const barrier = (x, z, w, depth, h = 2.65) => ({ x, z, w, depth, h });
const mission = (data) => ({
  start: [0, 8],
  gate: [0, -9],
  hold: 5,
  limit: 12,
  plateRadius: 2,
  barriers: [],
  ...data,
});

export const ECO_MISSIONS = [
  mission({
    id: 'doble-turno', name: 'Doble turno', plate: [-5, 3],
    brief: 'Grabá un recorrido hasta la placa izquierda. Tu Eco lo repite y abre el portón mientras vos cruzás.',
    route: [[0, 8], [-5, 3]],
  }),
  mission({
    id: 'espejo', name: 'Vuelta en espejo', start: [-1, 9], gate: [-4, -8], plate: [6, 3],
    brief: 'Grabá por la derecha. En el segundo turno, dejá que el Eco tome ese camino y buscá el portón a tu izquierda.',
    route: [[-1, 9], [6, 3]],
  }),
  mission({
    id: 'servicio', name: 'Pasillo de servicio', plate: [-7, -3], gate: [3, -9], limit: 15,
    brief: 'Rodeá el tabique por la marca ámbar para grabar. Cuando vuelva tu Eco, tomá el pasillo ancho hacia el portón.',
    route: [[0, 8], [-7, 7], [-7, -3]],
    barriers: [barrier(-4, 0.7, 0.85, 9)],
  }),
  mission({
    id: 'salto', name: 'Salto de mantenimiento', plate: [-5, -4], gate: [4, -9], limit: 14,
    brief: 'Saltá el resalto de goma para llegar a la placa. En la repetición, saltalo por el lado del portón.',
    route: [[0, 8], [-5, 3], [-5, -4]],
    barriers: [barrier(0, 0, 22, 0.72, 0.62)],
  }),
  mission({
    id: 'pulso', name: 'Pulso compartido', plate: [-6, 1], hold: 7, limit: 15,
    runnerRelay: station(6, -1),
    brief: 'En el segundo turno, pisá el contacto azul para habilitar el portón. El Eco tiene que sostener la placa ámbar al mismo tiempo.',
    route: [[0, 8], [-6, 1]],
  }),
  mission({
    id: 'registro', name: 'Ruta registrada', plate: [-6, -4], gate: [4, -9], hold: 6, limit: 17,
    echoRelay: station(6, 4),
    brief: 'Pasá primero por el sensor ámbar y después sostené la placa. Tu Eco tiene que repetir esos pasos en orden.',
    route: [[0, 8], [6, 4], [6, -4], [-6, -4]],
    barriers: [barrier(-3, 0.2, 12, 0.65)],
  }),
  mission({
    id: 'reloj', name: 'A contrarreloj', start: [0, 11], plate: [-8, -6], gate: [0, -11], hold: 2.5, limit: 12,
    brief: 'La placa solo guarda dos segundos y medio. Corré hacia el portón en cuanto empiece la repetición.',
    route: [[0, 11], [-8, 4], [-8, -6]],
  }),
  mission({
    id: 'zigzag', name: 'Zigzag industrial', start: [-5, 9], plate: [-7, -6], gate: [6, -10], hold: 8, limit: 21,
    brief: 'Grabá un zigzag entre los tabiques. En el segundo turno, recorré el mismo pasillo y salí por la derecha.',
    route: [[-5, 9], [7, 5], [7, 1], [-7, 0.5], [-7, -6]],
    barriers: [barrier(-3.0, 2.7, 14.7, 0.8), barrier(3, -2, 14.7, 0.8)],
  }),
  mission({
    id: 'contrapeso', name: 'Contrapeso', plate: [-7, 1], gate: [-4, -9], hold: 8, limit: 16,
    runnerRelay: station(5, -3), runnerRelaySeconds: 3.5,
    brief: 'Tu contacto azul se apaga a los tres segundos y medio. Activá el contacto y cruzá antes de que se corte.',
    route: [[0, 8], [-7, 1]],
  }),
  mission({
    id: 'circuito', name: 'Circuito cerrado', start: [1, 10], plate: [-7, -5], gate: [6, -10], hold: 7, limit: 20,
    echoRelay: station(-6, 6), runnerRelay: station(7, -3), runnerRelaySeconds: 4,
    brief: 'Grabá el sensor ámbar, el salto y la placa. Después activá el contacto azul y cruzá mientras ambos circuitos estén encendidos.',
    route: [[1, 10], [-6, 6], [-7, -5]],
    barriers: [barrier(0, 1, 22, 0.8, 0.70), barrier(-1, -4, 0.85, 7)],
  }),
];

const lift = (name, setting, x, platformH = 3.05, platformZ = -2.2) => ({
  kind: 'lift', name, setting, start: [0, 8], plate: [x, platformZ + 2.1],
  goal: [x, -9], platformZ, platformH, hold: 1.6, limit: 16,
});
const bridge = (name, setting, x) => ({
  kind: 'bridge', name, setting, start: [x, 8], routeX: x,
  nearBank: 5, farBank: -5.4, recordGoal: [x, -8.6], goal: [x, -11], limit: 18,
});
const sync = (name, setting, stops, city = false) => ({
  kind: 'sync', name, setting, start: [0, 9], goal: [0, -11], hold: 3.2,
  pairs: stops.map(([ex, ez, px, pz]) => ({ echo: station(ex, ez), player: station(px, pz) })),
  limit: 31, backdrop: city ? 'ciudad' : 'isla',
});

/* El segundo tramo cambia la tarea y el espacio respecto del primero. */
export const ECO_COURSES = {
  'doble-turno': lift('La cornisa del faro', 'faro', 0),
  espejo: bridge('Muelle de servicio', 'dique', -3.5),
  servicio: sync('Válvulas en paralelo', 'invernadero', [[-5, 4, 5, 4], [5, -4, -5, -4]]),
  salto: lift('El mirador de piedra', 'acantilado', -4, 3.15, -3.8),
  pulso: sync('Dos líneas de energía', 'central', [[-6, 4, 5, 2], [-6, -5, 6, -6]], true),
  registro: bridge('Pasarela de la cantera', 'cantera', 3.5),
  reloj: lift('La torre de señales', 'faro', 4, 3.25, -3),
  zigzag: bridge('Cruce de la esclusa', 'dique', 0),
  contrapeso: sync('Tres contrapesos', 'central', [[5, 5, -5, 5], [-6, 0, 6, 0], [5, -6, -5, -6]], true),
  circuito: sync('La red del invernadero', 'invernadero', [[-6, 5, 4, 3], [5, 1, -6, 0], [-6, -7, 6, -6]]),
};

/* Algunas misiones arrancan directamente en el campo, sin un portón inicial. */
export const ECO_OPENERS = {
  espejo: lift('Escalón del rompeolas', 'acantilado', 4),
  servicio: bridge('Canal de riego', 'dique', 3.5),
  pulso: lift('La terraza del transformador', 'acantilado', -4),
  contrapeso: bridge('Cruce de carga', 'cantera', -3.5),
  circuito: lift('El acceso a los viveros', 'faro', 0),
};

/* ---------- 100 niveles: las 10 salas de arriba, sus variantes y salas donde hay que usar objetos ---------- */
const BASE = ECO_MISSIONS.slice();
const flip = ([x, z]) => [-x, z];
const flipStation = (s) => s && { ...s, x: -s.x };
function mirrorMission(m) {
  return {
    ...m, start: flip(m.start), gate: flip(m.gate), plate: flip(m.plate), route: m.route.map(flip),
    barriers: m.barriers.map((b) => ({ ...b, x: -b.x })), echoRelay: flipStation(m.echoRelay), runnerRelay: flipStation(m.runnerRelay),
  };
}
function mirrorCourse(c) {
  if (!c) return c;
  if (c.kind === 'lift') return { ...c, start: flip(c.start), plate: flip(c.plate), goal: flip(c.goal) };
  if (c.kind === 'bridge') return { ...c, start: flip(c.start), routeX: -c.routeX, recordGoal: flip(c.recordGoal), goal: flip(c.goal) };
  return { ...c, start: flip(c.start), goal: flip(c.goal), pairs: c.pairs.map((p) => ({ echo: flipStation(p.echo), player: flipStation(p.player) })) };
}
/* más difícil: menos tiempo para grabar, la placa aguanta menos y el contacto azul se apaga antes */
function harder(m, k) {
  const out = { ...m, limit: Math.round(m.limit * (k === 2 ? 0.8 : 0.88) * 10) / 10, hold: Math.max(2.5, m.hold - (k === 2 ? 3 : 1.5)) };
  if (m.runnerRelaySeconds) out.runnerRelaySeconds = Math.max(Math.min(2, m.runnerRelaySeconds), Math.round(m.runnerRelaySeconds * (k === 2 ? 0.75 : 0.85) * 10) / 10);
  return out;
}
const VARIANTS = [
  { tag: 'al revés', mirror: true, hard: 0 }, { tag: 'rápido', mirror: false, hard: 1 }, { tag: 'al revés y rápido', mirror: true, hard: 1 },
  { tag: 'desafío', mirror: false, hard: 2 }, { tag: 'al revés y desafío', mirror: true, hard: 2 }, { tag: 'revancha', mirror: false, hard: 0 },
];
const ITEM_NAME = { botas: 'Botas Saltarinas', impulso: 'Resorte', turbo: 'Zapatillas Turbo' };
/* salas con objeto: el objeto se entrega en cada intento, al grabar y al repetir */
const ITEM_ROOMS = [
  mission({
    id: 'muro-alto', name: 'Muro alto', start: [0, 9], plate: [-5, -4], gate: [5, -10], hold: 7, limit: 15, items: ['botas'],
    brief: 'Te damos Botas Saltarinas: usalas (clic) y saltá el muro para llegar a la placa. En la repetición vas a tener que saltarlo otra vez.',
    route: [[0, 9], [-2, 3], [-5, -4]], barriers: [barrier(0, 1.2, 22, 0.9, 2.4)],
  }),
  mission({
    id: 'muro-porton', name: 'Muro del portón', start: [0, 9], plate: [-6, 4], gate: [3, -10], hold: 8, limit: 12, items: ['botas'],
    brief: 'La placa está de tu lado, pero el portón queda detrás de un muro alto. Cuando tu Eco pise la placa, usá las Botas Saltarinas y saltá.',
    route: [[0, 9], [-6, 4]], barriers: [barrier(0, -3.5, 22, 0.9, 2.4)],
  }),
  mission({
    id: 'muro-gigante', name: 'Muro gigante', start: [0, 9], plate: [5, -4], gate: [-5, -10], hold: 8, limit: 15, items: ['impulso'],
    brief: 'Este muro es demasiado alto hasta para las botas. Usá el Resorte para pasarlo por arriba, al grabar y al repetir.',
    route: [[0, 9], [2, 3], [5, -4]], barriers: [barrier(0, 1, 22, 1.1, 5)],
  }),
  mission({
    id: 'torre-porton', name: 'Torre del portón', start: [0, 9], plate: [6, 4], gate: [-3, -10], hold: 8, limit: 12, items: ['impulso'],
    brief: 'Grabá hasta la placa. Después, con tu Eco en la placa, usá el Resorte para saltar el muro gigante y salir por el portón.',
    route: [[0, 9], [6, 4]], barriers: [barrier(0, -3.5, 22, 1.1, 5)],
  }),
  mission({
    id: 'contacto-lejano', name: 'Contacto lejano', start: [6, 9], plate: [-6, 3], gate: [-8, -12], hold: 9, limit: 14, items: ['turbo'],
    runnerRelay: station(9, 11), runnerRelaySeconds: 2,
    brief: 'El contacto azul está lejísimo del portón y se apaga a los 2 s. Con tu Eco en la placa, usá las Zapatillas Turbo, pisá el contacto y corré con Shift.',
    route: [[6, 9], [-6, 3]],
  }),
  mission({
    id: 'doble-muro', name: 'Doble muro', start: [-6, 10], plate: [6, -7], gate: [-5, -11], hold: 8, limit: 18, items: ['botas'],
    brief: 'Dos muros altos en zigzag. Las Botas Saltarinas duran 15 s: usalas y saltá los dos para llegar a la placa.',
    route: [[-6, 10], [-6, 6], [6, 1], [6, -7]], barriers: [barrier(-3, 4, 16, 0.9, 2.4), barrier(3, -2, 16, 0.9, 2.4)],
  }),
];
/* el segundo tramo de cada nivel nuevo sale de los diez de arriba, a veces dado vuelta */
const COURSE_POOL = BASE.map((m) => ECO_COURSES[m.id]);
const NEW_LEVELS = [];
let made = 0;
const addLevel = (base, v, n) => {
  let m = v.mirror ? mirrorMission(base) : { ...base };
  if (v.hard) m = harder(m, v.hard);
  const id = `${base.id}--${v.tag.replace(/ /g, '-').normalize('NFD').replace(/[^a-z-]/g, '')}`;
  m = { ...m, id, name: `${base.name} · ${v.tag}`, recordHold: base.id === 'doble-turno' ? m.hold : base.recordHold };
  const c = COURSE_POOL[(n * 3 + 1) % COURSE_POOL.length];
  ECO_COURSES[id] = n % 2 ? mirrorCourse(c) : c;
  if (ECO_OPENERS[base.id]) ECO_OPENERS[id] = v.mirror ? mirrorCourse(ECO_OPENERS[base.id]) : ECO_OPENERS[base.id];
  NEW_LEVELS.push(m); made++;
};
/* las salas con objeto también tienen su primera versión, sin sufijo */
ITEM_ROOMS.forEach((m, i) => { const c = COURSE_POOL[(i * 7 + 4) % COURSE_POOL.length]; ECO_COURSES[m.id] = i % 2 ? mirrorCourse(c) : c; });
const itemQueue = [];
ITEM_ROOMS.forEach((m) => itemQueue.push([m, null]));
for (const v of VARIANTS.slice(0, 4)) ITEM_ROOMS.forEach((m) => itemQueue.push([m, v]));
const baseQueue = [];
for (const v of VARIANTS) BASE.forEach((m) => baseQueue.push([m, v]));
/* cada tres niveles, uno con objeto */
for (let n = 0; NEW_LEVELS.length < 90; n++) {
  const q = n % 3 === 2 && itemQueue.length ? itemQueue.shift() : baseQueue.shift() || itemQueue.shift();
  if (!q) break;
  const [m, v] = q;
  if (v) addLevel(m, v, n); else { NEW_LEVELS.push(m); made++; }
}
ECO_MISSIONS.push(...NEW_LEVELS);
export const ECO_ITEM_NAME = ITEM_NAME;
