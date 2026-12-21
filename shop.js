/* ECO — avatares, monedas y tienda (todo se guarda en este navegador) */

export const RARS = [
  { n: 'Común', c: '#b4bac1', price: 600 },
  { n: 'Poco común', c: '#55cc5f', price: 1200 },
  { n: 'Raro', c: '#3f97f0', price: 2400 },
  { n: 'Épico', c: '#bb66f5', price: 4500 },
  { n: 'Legendario', c: '#f9ab2a', price: 8000 },
  { n: 'Ultra', c: '#8fe3ff', price: 15000 },
  { n: 'SECRETO', c: '#ff2b4e', price: 0 },
  { n: '???', c: '#ff5cf0', price: 0 },
];
/* 40 estilos a mano + 125 combinaciones (oficio × paleta), cada uno en 3 cuerpos: 495 en la tienda, más 25 exclusivos de cofres */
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
/* oficios: ropa, sombrero y habilidad */
const ARCH = [
  ['Pirata', 'atrapar', 'capa cinturon', 'bandana'], ['Ninja', 'sigilo', 'bufanda cinturon', 'vincha'], ['Chef', 'construir', 'pechera corbata', 'chef'],
  ['Buzo', 'nado', 'aleta botitas', 'visor'], ['Vikingo', 'construir', 'capa hombreras', 'cuernos'], ['Mago', 'eco', 'capa orbes', 'conico'],
  ['Caballero', 'atrapar', 'pechera hombreras capa', 'casco'], ['Surfista', 'nado', 'bufanda', 'gafas'], ['Esquiador', 'velocidad', 'bufanda guantes botitas', 'beanie'],
  ['Rockero', 'luz', 'hombreras guantes', 'cresta'], ['DJ', 'eco', 'aura', 'auriculares'], ['Detective', 'sigilo', 'capa corbata', 'galera'],
  ['Vaquero', 'atrapar', 'cinturon botitas bufanda', 'sombrero'], ['Piloto', 'planeo', 'bufanda mochila', 'piloto'], ['Abeja', 'iman', 'alas', 'antenas'],
  ['Gato', 'sigilo', 'cola', 'orejas'], ['Zorro', 'velocidad', 'cola bufanda', 'orejas'], ['Dino', 'salto', 'cola pinchos', 'cresta'],
  ['Mariposa', 'planeo', 'alas', 'antenas'], ['Robot', 'objetos', 'jetpack hombreras', 'antenas'], ['Monarca', 'iman', 'capa', 'corona'],
  ['Polar', 'hielo', 'bufanda mochila botitas', 'capucha'], ['Bombero', 'hielo', 'mochila pechera botitas', 'casco'], ['Jardinero', 'construir', 'pechera guantes', 'sombrero'],
  ['Patinador', 'velocidad', 'guantes botitas', 'casco'], ['Payaso', 'salto', 'corbata', 'flor'], ['Científico', 'objetos', 'pechera corbata', 'gafas'],
  ['Guardaparque', 'sigilo', 'mochila cinturon', 'sombrero'], ['Duende', 'eco', 'cinturon botitas', 'conico'], ['Tiburón', 'nado', 'aleta cola', 'gorra'],
  ['Búho', 'planeo', 'alas', 'orejas'], ['Cartero', 'velocidad', 'mochila', 'gorra'], ['Oso', 'luz', 'cola', 'orejas'],
  ['Yeti', 'hielo', 'bufanda', 'beanie'], ['Explorador', 'iman', 'mochila cinturon', 'sombrero'], ['Bailarín', 'salto', 'falda', 'tiara'],
  ['Hechicero', 'eco', 'capa aura', 'capucha'], ['Ciclista', 'velocidad', 'botitas', 'casco'], ['Granjero', 'construir', 'pechera', 'sombrero'],
];
/* paletas: colores y estampado */
const COLS = [
  ['Coral', 0xff7f6a, 0x2a5a6a, 0xfff0e0, 'rayas'], ['Lunar', 0xd8dcea, 0x3a3f5a, 0xfff6a0, 'puntos'], ['Solar', 0xffc23a, 0xd8502a, 0xfff6c0, 'degrade'],
  ['Ártico', 0xe8f6ff, 0x5a8ab8, 0x9fe8ff, 'cuadros'], ['Pastel', 0xf6c6e0, 0xa6d8f0, 0xfff2a6, 'puntos'], ['Volcán', 0x3a2a28, 0xff6a1a, 0xffd23f, 'camuflaje'],
  ['Bosque', 0x3f6b3a, 0x6b4a2a, 0xd8e8a0, 'camuflaje'], ['Medianoche', 0x1a2040, 0x0a0a18, 0x8fa8ff, ''], ['Aurora', 0x4ae0b0, 0x6a3ab8, 0xe0fff4, 'degrade'],
  ['Cereza', 0xd8243a, 0x4a0a14, 0xfff0f0, 'puntos'], ['Kiwi', 0x8ac83a, 0x5a3a1a, 0xf0ffd0, 'puntos'], ['Arándano', 0x3a4ab8, 0x1a1a48, 0xc8d0ff, 'rayas'],
  ['Caramelo', 0xd8903a, 0x7a3a14, 0xffe6c0, 'zigzag'], ['Tropical', 0x2ad8c0, 0xff7a3a, 0xffe04a, 'zigzag'], ['Arcilla', 0xb87a5a, 0x5a3a2a, 0xf2dcc8, ''],
  ['Niebla', 0xa8b0b8, 0x5a626a, 0xe8eef4, 'degrade'], ['Oliva', 0x7a7a3a, 0x3a3a1a, 0xe8e0b0, 'camuflaje'], ['Fresa', 0xff5a7a, 0x3a9a4a, 0xffe0e8, 'puntos'],
  ['Lima', 0xc8f03a, 0x2a4a1a, 0xffffff, 'rayas'], ['Tinta', 0x24262e, 0x4a4e5a, 0xe0e4ea, 'zigzag'], ['Cobalto', 0x1a4ad8, 0xe8eef8, 0xffd23f, 'rayas'],
  ['Bronce', 0xa8743a, 0x4a2a10, 0xffe0a0, '', 1], ['Perla', 0xf4f0e8, 0xc8b8a8, 0xffffff, '', 1], ['Jade', 0x2a9a6a, 0x0f3a2a, 0xd8ffe8, 'cuadros'],
  ['Rubí', 0xc81a3a, 0x3a0410, 0xffd0d8, '', 1], ['Ámbar', 0xf0a020, 0x5a3a0a, 0xfff0c0, 'degrade'], ['Ceniza', 0x6a6a6a, 0x2a2a2a, 0xff7a3a, 'camuflaje'],
  ['Pradera', 0x9ad86a, 0xf2e6a0, 0xffffff, 'cuadros'], ['Desierto', 0xe0c08a, 0x9a6a3a, 0x3a8ab8, 'zigzag'], ['Lago', 0x5ab0d8, 0x1a4a6a, 0xe8f8ff, 'rayas'],
  ['Rosa', 0xff9ac8, 0xffffff, 0xd84a8a, 'cuadros'], ['Mandarina', 0xff8a2a, 0x2a2a2a, 0xfff0d0, 'rayas'], ['Ciruela', 0x6a2a5a, 0x2a0a20, 0xffc8f0, 'puntos'],
  ['Hielo Azul', 0x9ad8ff, 0xffffff, 0x3a8ae8, 'cuadros'], ['Sandía', 0x3aa84a, 0xff4a5a, 0x1a1a1a, 'rayas'], ['Chocolate', 0x5a3420, 0x2a160a, 0xffc8a0, 'cuadros'],
];
const GEN = [], seenGen = new Set();
for (let i = 0; GEN.length < 125 && i < 2000; i++) {
  const A = ARCH[i % ARCH.length], C = COLS[(i * 11 + Math.floor(i / ARCH.length) * 5) % COLS.length], name = `${A[0]} ${C[0]}`;
  if (seenGen.has(name)) continue; seenGen.add(name);
  const h = (GEN.length * 37 + 13) % 100, rar = h < 30 ? 0 : h < 55 ? 1 : h < 73 ? 2 : h < 86 ? 3 : h < 95 ? 4 : 5;
  const fit = A[2].split(' ');
  if (rar >= 4 && !fit.includes('aura')) fit.push('aura');
  if (rar >= 5 && !fit.includes('orbes')) fit.push('orbes');
  GEN.push({ name, arch: A[0], p: C[1], s: C[2], a: C[3], acc: A[3], rar, metal: !!C[5] || rar >= 5, st: [A[1], fit.join(' '), C[4]] });
}
for (const T of GEN) {
  for (const [body, bn] of BODIES) {
    const id = ('g-' + T.name + '-' + body).toLowerCase().normalize('NFD').replace(/[^a-z0-9-]/g, '');
    AVATARS.push({ id, name: `${T.name} · ${bn}`, theme: T.name, arch: T.arch, st: T.st, body, rar: T.rar, price: RARS[T.rar].price, pal: { body, primary: T.p, secondary: T.s, accent: T.a, acc: T.acc, metal: T.metal, glider: T.a === 0xffffff ? T.p : T.a } });
  }
}
/* exclusivos: 20 SECRETO y 5 ??? (solo salen de sus cofres) */
const X = (id, name, body, rar, p, s, a, acc, fit, pat, ab, metal = false) => ({ id, name, body, rar, price: 0, only: rar === 7 ? '???' : 'SECRETO', st: [ab, fit, pat], pal: { body, primary: p, secondary: s, accent: a, acc, metal, rainbow: rar === 7, glider: a === 0xffffff ? p : a } });
export const EXCLUSIVE = [
  X('carmesi', 'Carmesí', 'x', 6, 0xff2b4e, 0x1a0408, 0xff2b4e, 'cuernos', 'capa hombreras aura', 'zigzag', 'atrapar', true),
  X('eclipse', 'Eclipse', 'm', 6, 0x2a2440, 0x1a0a14, 0xff2b4e, 'halo', 'capa orbes', 'degrade', 'sigilo'),
  X('fenix', 'Fénix', 's', 6, 0xff7a20, 0xffd23f, 0xffd23f, 'cresta', 'alas cola aura', 'degrade', 'planeo'),
  X('abismo', 'Abismo', 's', 6, 0x0a1a3a, 0x000814, 0x46f2e2, 'casco', 'aleta aura', 'camuflaje', 'nado'),
  X('nebula', 'Nébula', 'm', 6, 0x6a3ab8, 0x1a0a3a, 0xff8af0, 'antenas', 'alas orbes', 'puntos', 'eco'),
  X('vortice', 'Vórtice', 'x', 6, 0x2a2a2a, 0xff2b4e, 0xffffff, 'halo', 'jetpack aura', 'rayas', 'velocidad'),
  X('espectro', 'Espectro', 'm', 6, 0xe8f0ff, 0x8a96c8, 0x9ad8ff, 'capucha', 'capa orbes', 'degrade', 'sigilo'),
  X('obsidiana', 'Obsidiana', 'x', 6, 0x14141a, 0x3a0a4a, 0xc040ff, 'corona', 'hombreras pechera aura', '', 'objetos', true),
  X('cometa', 'Cometa', 's', 6, 0x3a8ae8, 0xffffff, 0xffd23f, 'visor', 'jetpack aura', 'zigzag', 'velocidad'),
  X('brasa', 'Brasa', 'm', 6, 0x3a1008, 0xff5a10, 0xffd23f, 'cuernos', 'pinchos aura', 'camuflaje', 'hielo'),
  X('cuervo', 'Cuervo', 's', 6, 0x1a1a20, 0x2a2a3a, 0xff2b4e, 'piloto', 'alas bufanda', '', 'planeo'),
  X('quimera', 'Quimera', 'x', 6, 0x8a1a3a, 0xf2c230, 0x46f2e2, 'cuernos', 'alas cola pinchos', 'camuflaje', 'salto'),
  X('umbra', 'Umbra', 'm', 6, 0x0a0a10, 0x2a0410, 0xff2b4e, 'capucha', 'capa aura', '', 'sigilo'),
  X('relampago', 'Relámpago', 's', 6, 0xf2e04a, 0x1a1a2a, 0xffffff, 'vincha', 'bufanda aura botitas', 'zigzag', 'velocidad'),
  X('faraon', 'Faraón', 'x', 6, 0xe0b040, 0x1a3a8a, 0x46f2e2, 'corona', 'capa pechera', 'rayas', 'iman', true),
  X('centinela', 'Centinela', 's', 6, 0x5a6a7a, 0x1a2028, 0xff2b4e, 'casco', 'hombreras pechera jetpack', 'cuadros', 'atrapar', true),
  X('rubinegro', 'Rubí Negro', 'm', 6, 0x1a0408, 0xc81a3a, 0xffd0d8, 'tiara', 'capa orbes falda', 'puntos', 'objetos'),
  X('kraken', 'Kraken', 's', 6, 0x2a5a5a, 0x0a1a1a, 0xff6ab0, 'visor', 'aleta cola', 'puntos', 'nado'),
  X('medusa', 'Medusa', 'm', 6, 0xff8ac8, 0x3a1a6a, 0x9fe8ff, 'halo', 'aleta orbes', 'puntos', 'nado'),
  X('tormentaroja', 'Tormenta Roja', 'x', 6, 0x8a0a1a, 0x1a0a0a, 0xff9a2a, 'antenas', 'capa aura', 'zigzag', 'luz'),
  X('prisma', 'Prisma', 'x', 7, 0xff5cf0, 0x34c6ff, 0xffffff, 'corona', 'alas orbes aura', '', 'objetos', true),
  X('arcoiris', 'Arcoíris', 'm', 7, 0xff5c5c, 0x5cff9a, 0xffffff, 'tiara', 'alas aura falda', '', 'salto'),
  X('holograma', 'Holograma', 's', 7, 0x5cf0ff, 0xff5cf0, 0xffffff, 'visor', 'aura orbes jetpack', '', 'eco'),
  X('infinito', 'Infinito', 'x', 7, 0xffd23f, 0x8a5cff, 0xffffff, 'halo', 'capa orbes aura', '', 'velocidad', true),
  X('caleidoscopio', 'Caleidoscopio', 's', 7, 0x5cff5c, 0xff9a2a, 0xffffff, 'cresta', 'alas cola aura', '', 'planeo'),
];
AVATARS.push(...EXCLUSIVE);

/* ---------- estilo de cada skin: ropa distinta, estampado y habilidad ---------- */
/* slots: espalda, columna, cuello, cintura, hombros, pecho, manos, pies, cola, efecto */
export const PIECE_SLOT = { capa: 'esp', mochila: 'esp', alas: 'esp', jetpack: 'esp', aleta: 'esp', pinchos: 'col', bufanda: 'cue', corbata: 'cue', cinturon: 'cin', falda: 'cin', hombreras: 'hom', pechera: 'pec', guantes: 'man', botitas: 'pie', cola: 'cola', aura: 'fx', orbes: 'fx2' , armadura: 'pec', inflado: 'pec', chaleco: 'pec', delantal: 'pec', overol: 'pec', tunica: 'cin', gabardina: 'cin', gorguera: 'cue' };
export const PIECE_NAME = { capa: 'Capa', mochila: 'Mochila', alas: 'Alas', jetpack: 'Mochila cohete', aleta: 'Aleta', pinchos: 'Púas', bufanda: 'Bufanda', corbata: 'Moño', cinturon: 'Cinturón', falda: 'Pollera', hombreras: 'Hombreras', pechera: 'Pechera', guantes: 'Guantes', botitas: 'Botas', cola: 'Cola', aura: 'Aura', orbes: 'Orbes' , armadura: 'Armadura', inflado: 'Campera inflada', tunica: 'Túnica', gabardina: 'Gabardina', chaleco: 'Chaleco', delantal: 'Delantal', overol: 'Overol', gorguera: 'Gorguera' };
export const PAT_NAME = { rayas: 'rayas', puntos: 'lunares', cuadros: 'cuadros', camuflaje: 'manchas', degrade: 'degradé', zigzag: 'zigzag' };
const STYLE = {
  Arena: ['velocidad', 'bufanda', ''], Pizarra: ['construir', 'mochila', 'cuadros'], Musgo: ['sigilo', 'capa', 'camuflaje'], Ladrillo: ['construir', 'cinturon botitas', ''],
  Cielo: ['planeo', 'alas', 'degrade'], Menta: ['nado', 'aleta', 'puntos'], Durazno: ['iman', 'mochila corbata', ''], Lavanda: ['eco', 'bufanda', 'puntos'],
  Carbón: ['luz', 'hombreras cinturon', ''], Nieve: ['hielo', 'bufanda botitas', 'rayas'], Mostaza: ['iman', 'corbata', 'cuadros'], Vino: ['sigilo', 'capa', 'zigzag'],
  Océano: ['nado', 'aleta botitas', 'rayas'], Cacao: ['salto', 'mochila', 'puntos'], Limón: ['velocidad', 'cola', 'zigzag'], Chicle: ['salto', 'cola falda', 'puntos'],
  Turquesa: ['nado', 'aleta', 'degrade'], Fuego: ['hielo', 'pinchos', 'degrade'], Selva: ['sigilo', 'capa cinturon', 'camuflaje'], Uva: ['eco', 'cola', 'puntos'],
  Cobre: ['construir', 'jetpack', ''], Glaciar: ['hielo', 'hombreras', 'rayas'], Atardecer: ['planeo', 'alas', 'degrade'], Noche: ['sigilo', 'capa', 'camuflaje'],
  Neón: ['velocidad', 'aura guantes', 'zigzag'], Galaxia: ['eco', 'capa orbes', 'puntos'], Magma: ['hielo', 'pinchos guantes', 'camuflaje'], Zafiro: ['objetos', 'pechera hombreras', ''],
  Esmeralda: ['iman', 'capa pechera', ''], Corsario: ['atrapar', 'capa cinturon', 'rayas'], Astronauta: ['planeo', 'jetpack guantes botitas', ''], Dragón: ['luz', 'alas cola pinchos', 'camuflaje'],
  Tormenta: ['velocidad', 'capa aura', 'zigzag'], Sombra: ['sigilo', 'bufanda guantes', ''], Shogun: ['atrapar', 'hombreras falda pechera', 'cuadros'], Hada: ['planeo', 'alas falda', 'puntos'],
  'Oro Real': ['iman', 'capa hombreras', ''], Cromo: ['objetos', 'jetpack aura', ''], Ángel: ['luz', 'alas aura', ''], 'Eco Puro': ['eco', 'orbes aura alas', ''],
  Recluta: ['velocidad', '', ''],
};
/* cada cuerpo suma una prenda distinta para que el mismo estilo no se vea igual en los tres */
const EXTRAS = ['bufanda', 'mochila', 'cinturon', 'guantes', 'botitas', 'corbata', 'hombreras', 'falda', 'cola', 'pechera'];
const ALT_PAT = ['rayas', 'puntos', 'cuadros', 'zigzag', 'degrade', 'camuflaje'];
AVATARS.forEach((a, i) => {
  const st = a.st || STYLE[a.theme || a.name] || STYLE.Recluta;
  const fit = st[1] ? st[1].split(' ') : [];
  const bi = ['s', 'm', 'x'].indexOf(a.body);
  if (a.theme && !a.only) {
    const used = new Set(fit.map((f) => PIECE_SLOT[f]));
    for (let k = 0; k < EXTRAS.length; k++) { const e = EXTRAS[(i * 3 + bi * 4 + k) % EXTRAS.length]; if (!used.has(PIECE_SLOT[e])) { if (bi > 0) fit.push(e); break; } }
  }
  a.pal.fit = fit;
  a.pal.pat = a.theme && !a.only && bi === 2 && !st[2] ? ALT_PAT[i % ALT_PAT.length] : st[2];
  a.ab = st[0];
});
/* ---------- looks: disfraz de cabeza, contextura, cara y ropa de torso, para que no sean todas iguales ---------- */
export const HEAD_NAME = { oso: 'Oso', gato: 'Gato', rana: 'Rana', dino: 'Dino', pulpo: 'Pulpo', calabaza: 'Calabaza', tele: 'Tele', escafandra: 'Escafandra', astronauta: 'Casco espacial', yelmo: 'Yelmo', pollito: 'Pollito', panda: 'Panda', zorro: 'Zorro', buho: 'Búho', tiburon: 'Tiburón', unicornio: 'Unicornio', hongo: 'Hongo', abeja: 'Abeja', pinguino: 'Pingüino', estrella: 'Estrella', cubo: 'Cubo', yeti: 'Yeti' };
export const SIL_NAME = { fornido: 'fornido', flaco: 'flaco', petiso: 'bajito', alto: 'alto', panzon: 'panzón', gigante: 'gigante' };
const ARCH_LOOK = {
  Pirata: { sil: 'fornido', face: 'parche', add: 'chaleco' }, Ninja: { sil: 'flaco', face: 'mascara' }, Chef: { sil: 'panzon', face: 'bigote', add: 'delantal' },
  Buzo: { head: 'escafandra' }, Vikingo: { sil: 'gigante', face: 'barba', add: 'chaleco' }, Mago: { sil: 'alto', face: 'barba', add: 'tunica', hair: 0xe8e8ea },
  Caballero: { head: 'yelmo', sil: 'fornido', add: 'armadura' }, Surfista: { sil: 'flaco' }, Esquiador: { add: 'inflado' },
  Rockero: { sil: 'flaco', add: 'chaleco' }, DJ: { add: 'inflado', face: 'antifaz' }, Detective: { add: 'gabardina', face: 'bigote' },
  Vaquero: { sil: 'alto', face: 'bigote', add: 'chaleco' }, Piloto: { add: 'inflado' }, Abeja: { head: 'abeja', sil: 'petiso' },
  Gato: { head: 'gato' }, Zorro: { head: 'zorro', sil: 'flaco' }, Dino: { head: 'dino', sil: 'fornido' },
  Mariposa: { sil: 'flaco', face: 'antifaz' }, Robot: { head: 'tele' }, Monarca: { sil: 'alto', add: 'tunica' },
  Polar: { head: 'pinguino', sil: 'petiso' }, Bombero: { sil: 'fornido', face: 'bigote', add: 'inflado' }, Jardinero: { sil: 'panzon', face: 'barba', add: 'overol' },
  Patinador: { sil: 'flaco' }, Payaso: { sil: 'panzon', face: 'nariz', add: 'gorguera' }, Científico: { add: 'gabardina' },
  Guardaparque: { face: 'barba', add: 'chaleco' }, Duende: { sil: 'petiso', face: 'barba' }, Tiburón: { head: 'tiburon' },
  Búho: { head: 'buho', sil: 'petiso' }, Cartero: { face: 'bigote', add: 'chaleco' }, Oso: { head: 'oso', sil: 'panzon' },
  Yeti: { head: 'yeti', sil: 'gigante' }, Explorador: { add: 'chaleco' }, Bailarín: { sil: 'flaco' },
  Hechicero: { sil: 'alto', add: 'tunica' }, Ciclista: { sil: 'flaco' }, Granjero: { face: 'barba', add: 'overol' },
};
/* cada tema tiene una versión disfrazada (cuál de los tres cuerpos va rotando) */
const THEME_HEAD = {
  Arena: 'cubo', Pizarra: 'tele', Musgo: 'hongo', Ladrillo: 'calabaza', Cielo: 'pollito', Menta: 'panda', Durazno: 'gato', Lavanda: 'unicornio',
  Carbón: 'yelmo', Nieve: 'yeti', Mostaza: 'abeja', Vino: 'buho', Océano: 'pulpo', Cacao: 'oso', Limón: 'pollito', Chicle: 'unicornio',
  Turquesa: 'tiburon', Fuego: 'zorro', Selva: 'rana', Uva: 'pulpo', Cobre: 'escafandra', Glaciar: 'pinguino', Atardecer: 'zorro', Noche: 'buho',
  Neón: 'tele', Galaxia: 'estrella', Magma: 'calabaza', Zafiro: 'estrella', Esmeralda: 'rana', Corsario: 'tiburon', Astronauta: 'astronauta',
  Dragón: 'dino', Tormenta: 'cubo', Sombra: 'gato', Shogun: 'yelmo', Hada: 'hongo', 'Oro Real': 'estrella', Cromo: 'tele', Ángel: 'unicornio', 'Eco Puro': 'astronauta',
};
const EX_LOOK = {
  carmesi: { sil: 'gigante' }, eclipse: { sil: 'alto', add: 'gabardina' }, fenix: { sil: 'flaco' }, abismo: { head: 'escafandra' }, nebula: { face: 'antifaz' },
  vortice: { add: 'inflado' }, espectro: { sil: 'alto', add: 'tunica' }, obsidiana: { sil: 'gigante', add: 'armadura' }, cometa: { head: 'astronauta' },
  brasa: { head: 'calabaza' }, cuervo: { head: 'buho' }, quimera: { head: 'dino', sil: 'fornido' }, umbra: { sil: 'flaco', face: 'mascara' },
  relampago: { sil: 'flaco', face: 'antifaz' }, faraon: { sil: 'alto', add: 'tunica' }, centinela: { head: 'yelmo', add: 'armadura', sil: 'fornido' },
  rubinegro: { face: 'antifaz', add: 'gabardina' }, kraken: { head: 'pulpo', sil: 'fornido' }, medusa: { sil: 'flaco' }, tormentaroja: { sil: 'gigante', add: 'inflado' },
  prisma: { head: 'estrella' }, arcoiris: { head: 'unicornio' }, holograma: { head: 'tele' }, infinito: { sil: 'alto', add: 'tunica' }, caleidoscopio: { head: 'cubo', sil: 'petiso' },
};
const SIL_ROT = ['fornido', 'flaco', 'alto', 'panzon', null, 'petiso', 'gigante', 'flaco', null, 'fornido', 'alto'];
const FACE_ROT = { s: ['barba', null, 'bigote', 'parche', 'antifaz', null, 'mascara', 'nariz'], m: ['antifaz', null, 'parche', 'mascara', null, 'nariz'], x: ['bigote', null, 'antifaz', 'parche', null, 'mascara', 'nariz'] };
const TORSO_ROT = ['chaleco', 'inflado', null, 'armadura', 'gabardina', 'tunica', null, 'delantal', 'overol', 'gorguera', 'chaleco', 'inflado'];
const TORSO_DROP = { armadura: ['pechera', 'hombreras'], inflado: ['pechera', 'hombreras', 'bufanda'], tunica: ['falda', 'cinturon'], gabardina: ['capa', 'falda'], delantal: ['pechera'], overol: ['pechera', 'corbata'], chaleco: ['pechera'], gorguera: ['bufanda', 'corbata'] };
const HAT_ON_COSTUME = new Set(['corona', 'halo', 'tiara', 'sombrero', 'galera', 'conico', 'gorra', 'chef', 'beanie']);
let themeN = 0; const themeIdx = new Map();
AVATARS.forEach((a, i) => {
  if (a.id === 'base') return;
  const bi = ['s', 'm', 'x'].indexOf(a.body);
  let L;
  if (a.only) L = EX_LOOK[a.id];
  else if (a.arch) L = ARCH_LOOK[a.arch];
  else if (a.theme) {
    if (!themeIdx.has(a.theme)) themeIdx.set(a.theme, themeN++);
    const t = themeIdx.get(a.theme), headBody = t % 3, k = t * 3 + bi;
    if (bi === headBody && THEME_HEAD[a.theme]) L = { head: THEME_HEAD[a.theme], sil: k % 4 === 0 ? 'petiso' : null };
    else {
      const fr = FACE_ROT[a.body] || FACE_ROT.s;
      L = { sil: SIL_ROT[k % SIL_ROT.length], face: fr[(t + bi * 2) % fr.length], add: TORSO_ROT[(t * 2 + bi) % TORSO_ROT.length] };
    }
  }
  if (!L) return;
  if (L.add) { const drop = TORSO_DROP[L.add] || []; a.pal.fit = a.pal.fit.filter((f) => !drop.includes(f) && !['armadura', 'inflado', 'tunica', 'gabardina', 'delantal', 'overol', 'chaleco'].includes(f)); a.pal.fit.push(L.add); }
  a.pal.look = { head: L.head || null, sil: L.sil || null, face: L.head ? null : L.face || null, hair: L.hair };
  if (L.head && a.pal.acc && !HAT_ON_COSTUME.has(a.pal.acc)) a.pal.acc = null;
  /* la versión disfrazada de un tema se llama como el disfraz */
  if (L.head && a.theme && !a.arch && !a.only) a.name = `${a.theme} · ${HEAD_NAME[L.head]}`;
});
/* ---------- más personajes: oficios nuevos con cabezas nuevas (ids aparte, no cambian los que ya existen) ---------- */
const ARCH2 = [
  ['León', 'atrapar', 'capa cola', null, { head: 'leon', sil: 'fornido' }], ['Mono', 'salto', 'cola guantes', null, { head: 'mono', sil: 'petiso' }],
  ['Perro', 'velocidad', 'cola bufanda', null, { head: 'perro' }], ['Alien', 'eco', 'aura orbes', null, { head: 'alien', sil: 'flaco' }],
  ['Conejo', 'salto', 'cola botitas', null, { head: 'conejo', sil: 'petiso' }], ['Samurái', 'atrapar', 'hombreras falda', 'casco', { sil: 'fornido', add: 'armadura' }],
  ['Superhéroe', 'velocidad', 'capa cinturon botitas', null, { face: 'antifaz', sil: 'fornido' }], ['Futbolista', 'velocidad', 'botitas', 'vincha', { sil: 'flaco' }],
  ['Agente', 'sigilo', 'corbata guantes', 'gafas', { add: 'gabardina' }], ['Rapero', 'eco', 'guantes botitas', 'gorra', { add: 'inflado' }],
  ['Arquitecta', 'construir', 'mochila', 'casco', {}], ['Mecánico', 'construir', 'guantes', 'gorra', { add: 'overol', face: 'bigote' }],
  ['Astronauta Real', 'planeo', 'jetpack guantes botitas', null, { head: 'astronauta' }], ['Robotín', 'objetos', 'hombreras aura', null, { head: 'tele', sil: 'petiso' }],
  ['Espía', 'sigilo', 'capa guantes', null, { face: 'mascara', sil: 'flaco' }],
];
const COLS2 = [['Selva', 0x2f9a4a, 0x0f3a1a, 0xf2e04a, 'camuflaje'], ['Arena', 0xd8b878, 0x6a4a24, 0xfff0d0, ''], ['Hielo', 0x9ad8ff, 0x1a4a7a, 0xffffff, 'degrade'], ['Volcán', 0xe8502a, 0x2a0a06, 0xffd23f, 'zigzag'], ['Noche', 0x2a2a6a, 0x0a0a1a, 0x8fe3ff, 'puntos'], ['Chicle', 0xff7ac8, 0x6a2a8a, 0xffffff, 'rayas']];
Object.assign(HEAD_NAME, { leon: 'León', mono: 'Mono', perro: 'Perro', alien: 'Alien', conejo: 'Conejo' });
let n2 = 0;
for (const [arch, ab, fit, acc, look] of ARCH2) {
  for (let k = 0; k < 2; k++) {
    const C = COLS2[(n2 * 5 + k * 3) % COLS2.length], name = `${arch} ${C[0]}`, h = (n2 * 41 + k * 17 + 7) % 100, rar = h < 28 ? 0 : h < 52 ? 1 : h < 72 ? 2 : h < 86 ? 3 : h < 95 ? 4 : 5;
    for (const [body, bn] of BODIES) {
      const id = ('n-' + name + '-' + body).toLowerCase().normalize('NFD').replace(/[^a-z0-9-]/g, '');
      const f = fit.split(' '); if (rar >= 4 && !f.includes('aura')) f.push('aura');
      AVATARS.push({ id, name: `${name} · ${look.head ? HEAD_NAME[look.head] || bn : bn}`, theme: name, arch, body, rar, price: RARS[rar].price, ab,
        pal: { body, primary: C[1], secondary: C[2], accent: C[3], acc: look.head ? null : acc, metal: rar >= 5, glider: C[3], fit: f, pat: C[4], look: { head: look.head || null, sil: look.sil || null, face: look.head ? null : look.face || null } } });
      if (look.add) { const a = AVATARS[AVATARS.length - 1]; const drop = TORSO_DROP[look.add] || []; a.pal.fit = a.pal.fit.filter((x) => !drop.includes(x)); a.pal.fit.push(look.add); }
    }
    n2++;
  }
}
/* ---------- Bananín (de Bruno): cinco bananas, cada una con su ropa. La ??? es cibernética y sale del cofre ??? ---------- */
const BANANAS = [
  ['bananin', 'Bananín', 0, 0, 'velocidad', 'guantes botitas'],
  ['bananin-playero', 'Bananín Playero', 2, 2, 'iman', 'guantes botitas'],
  ['super-bananin', 'Súper Bananín', 3, 3, 'salto', 'guantes botitas'],
  ['bananin-oro', 'Bananín de Oro', 4, 4, 'luz', 'guantes botitas aura'],
  ['bananin-ciber', 'Bananín Cibernético', 7, 7, 'objetos', 'guantes botitas orbes'],
];
export const BANANAS_IDS = BANANAS.map((b) => b[0]);
for (const [id, name, rar, tier, ab, fit] of BANANAS) {
  const gold = tier === 4, cy = tier === 7;
  const a = { id, name, body: 'x', rar, price: rar >= 6 ? 0 : RARS[rar].price, ab, banana: true,
    pal: { body: 'x', primary: gold ? 0xe8b84a : cy ? 0xb8c4cc : 0xf0cf3e, secondary: gold ? 0x8a5a10 : cy ? 0x2a2f36 : 0x6b4a1e, accent: cy ? 0x30ffe8 : gold ? 0xffe08a : 0xffffff, acc: null, metal: gold || cy, glider: cy ? 0x30ffe8 : 0xf2d23a, fit: fit.split(' '), pat: '', look: { full: 'banana', tier } } };
  if (rar === 7) { a.only = '???'; EXCLUSIVE.push(a); }
  AVATARS.push(a);
}
/* habilidades: chiquitas, y mejores cuanto más rara la skin */
const pct = (v) => Math.round(v * 100) + '%';
export const ABILS = {
  velocidad: { n: 'Pies Ligeros', i: '👟', min: 0.02, max: 0.1, d: (v) => `Corrés ${pct(v)} más rápido` },
  salto: { n: 'Resortes', i: '🦘', min: 0.04, max: 0.18, d: (v) => `Saltás ${pct(v)} más alto` },
  iman: { n: 'Bolsillos Hondos', i: '🧲', min: 0.4, max: 2.4, d: (v) => `Agarrás monedas y objetos desde ${v.toFixed(1)} m más lejos` },
  nado: { n: 'Aletas', i: '🐟', min: 0.08, max: 0.4, d: (v) => `Nadás ${pct(v)} más rápido` },
  planeo: { n: 'Planeador', i: '🪂', min: 0.06, max: 0.25, d: (v) => `Planeás ${pct(v)} más lento (llegás más lejos)` },
  sigilo: { n: 'Sigiloso', i: '🤫', min: 0.04, max: 0.2, d: (v) => `Los buscadores te ven ${pct(v)} más tarde` },
  objetos: { n: 'Batería Extra', i: '🔋', min: 0.06, max: 0.3, d: (v) => `Tus objetos duran ${pct(v)} más` },
  eco: { n: 'Eco Rápido', i: '✨', min: 0.08, max: 0.4, d: (v) => `Cargás la ranura Eco ${pct(v)} más rápido` },
  luz: { n: 'Brillo Propio', i: '💡', min: 4, max: 24, d: (v) => `En Último Brillo empezás con +${Math.round(v)} de luz` },
  hielo: { n: 'Sangre Caliente', i: '🔥', min: 0.08, max: 0.4, d: (v) => `Te descongelás ${pct(v)} más rápido` },
  atrapar: { n: 'Brazos Largos', i: '🙌', min: 0.1, max: 0.5, d: (v) => `Atrapás desde ${v.toFixed(1)} m más lejos` },
  construir: { n: 'Albañil', i: '🧱', min: 0.1, max: 0.5, d: (v) => `Juntás ${pct(v)} más materiales` },
};
export function abilityOf(av) {
  if (!av) return null;
  const A = ABILS[av.ab || 'velocidad'], k = av.ab || 'velocidad';
  const v = A.min + (A.max - A.min) * Math.min(7, av.rar) / 7;
  return { k, v, n: A.n, i: A.i, d: A.d(v), rar: av.rar };
}
/* los exclusivos solo salen de sus cofres y con probabilidad muy baja */
export const DROP = { 6: 0.04, 7: 0.02 };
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
/* picos (la herramienta de la mano): 15 formas × paletas = 60 */
const PICK_SHAPES = [['pico', 'Pico'], ['doble', 'Pico Doble'], ['martillo', 'Martillo'], ['pala', 'Pala'], ['hacha', 'Hachita'], ['llave', 'Llave Inglesa'], ['rastrillo', 'Rastrillo'], ['cristal', 'Pico de Cristal'], ['baston', 'Bastón Dulce'], ['remo', 'Remo'], ['estrella', 'Varita Estrella'], ['pescado', 'Pescado'], ['paleta', 'Chupetín'], ['escoba', 'Escoba'], ['sarten', 'Sartén'],
  ['cuchara', 'Cucharón'], ['guitarra', 'Guitarrita'], ['antorcha', 'Antorcha'], ['pincel', 'Pincel'], ['raqueta', 'Raqueta'], ['helado', 'Helado'], ['corazon', 'Varita Corazón'], ['rayo', 'Rayo'], ['zanahoria', 'Zanahoria'], ['bandera', 'Banderín']];
const PICK_PALS = [['Clásico', 0x6a4426, 0x55595e, 0x46f2e2], ['Bosque', 0x4a3a22, 0x3f6b3a, 0xd8e8a0], ['Coral', 0xf4f0e8, 0xff7f6a, 0x2a5a6a], ['Neón', 0x111214, 0x2aff9a, 0xff4fd8], ['Hielo', 0xd8e8f0, 0x9ad8ff, 0xffffff],
  ['Lava', 0x2a1a14, 0xff5a10, 0xffd23f], ['Dorado', 0x3a2a14, 0xe0b040, 0xffffff], ['Galaxia', 0x1a1030, 0x6a3ab8, 0x8fe3ff], ['Caramelo', 0xffffff, 0xff5a7a, 0xffd0e0], ['Sombra', 0x0a0a10, 0x2a2440, 0xff2b4e], ['Menta', 0xf4fff8, 0x8ee0c0, 0x2f6a5a], ['Arcoíris', 0xffffff, 0xff5cf0, 0x34c6ff],
  ['Cobalto', 0xe8eef8, 0x1a4ad8, 0xffd23f], ['Jade', 0x0f3a2a, 0x2a9a6a, 0xd8ffe8], ['Ámbar', 0x5a3a0a, 0xf0a020, 0xfff0c0], ['Ciruela', 0x2a0a20, 0x6a2a5a, 0xffc8f0]];
/* rarezas repartidas: en cada tanda de 20 hay 6 comunes, 5 poco comunes, 4 raros, 2 épicos, 2 legendarios y 1 ultra */
const PICK_RAR = [0, 1, 0, 2, 1, 0, 3, 1, 2, 0, 4, 1, 2, 3, 0, 5, 1, 2, 0, 4];
/* más rareza = pico más grande y más fuerte (rompe árboles, piedras y paredes más rápido) */
export const PICK_POWER = [1, 1.15, 1.3, 1.5, 1.75, 2, 2.4, 3];
export const PICK_SIZE = [1, 1.07, 1.15, 1.26, 1.4, 1.56, 1.75, 2];
export const PICK_SIZE_N = ['normal', 'un poco más grande', 'grande', 'grande', 'muy grande', 'enorme', 'gigante', 'colosal'];
export const PICKS = [];
{ let i = 0;
  PICK_SHAPES.forEach(([shape, sn], si) => { for (let k = 0; k < 4; k++) {
    const P = PICK_PALS[(si * 5 + k * 4 + Math.floor(si / 4)) % PICK_PALS.length];
    const rar = i === 0 ? 0 : PICK_RAR[i % PICK_RAR.length];
    const id = (shape + '-' + P[0]).toLowerCase().normalize('NFD').replace(/[^a-z0-9-]/g, '');
    if (!PICKS.some((q) => q.id === id)) { PICKS.push({ id, name: `${sn} ${P[0]}`, shape, rar, price: i === 0 ? 0 : Math.round(RARS[rar].price * 0.4 / 50) * 50, h: P[1], m: P[2], a: P[3], glow: rar >= 3, glowHead: rar >= 5, rainbow: P[0] === 'Arcoíris' }); i++; }
  } });
}
/* picos exclusivos: 10 SECRETO y 5 ??? (solo salen de sus cofres) */
const XP = (id, name, shape, rar, h, m, a, deco = '') => ({ id, name, shape, rar, price: 0, only: rar === 7 ? '???' : 'SECRETO', h, m, a, deco, glow: true, glowHead: true, rainbow: rar === 7 });
PICKS.push(
  XP('x-carmesi', 'Pico Carmesí', 'cristal', 6, 0x1a0408, 0xff2b4e, 0xff2b4e, 'cuernos'), XP('x-eclipse', 'Martillo Eclipse', 'martillo', 6, 0x0a0a10, 0x2a2440, 0xff2b4e, 'eclipse'),
  XP('x-abismo', 'Remo del Abismo', 'remo', 6, 0x000814, 0x0a1a3a, 0x46f2e2, 'tentaculos'), XP('x-nebula', 'Varita Nébula', 'estrella', 6, 0x1a0a3a, 0x6a3ab8, 0xff8af0, 'nube'),
  XP('x-vortice', 'Rayo Vórtice', 'rayo', 6, 0x1a1a1a, 0xff2b4e, 0xffffff, 'espiral'), XP('x-obsidiana', 'Hacha Obsidiana', 'hacha', 6, 0x14141a, 0x3a0a4a, 0xc040ff, 'cristales'),
  XP('x-cometa', 'Antorcha Cometa', 'antorcha', 6, 0x1a1a2a, 0x3a8ae8, 0xffd23f, 'cometa'), XP('x-brasa', 'Pala Brasa', 'pala', 6, 0x3a1008, 0xff5a10, 0xffd23f, 'llamas'),
  XP('x-relampago', 'Guitarra Relámpago', 'guitarra', 6, 0x1a1a2a, 0xf2e04a, 0xffffff, 'rayos'), XP('x-faraon', 'Pico del Faraón', 'doble', 6, 0x1a3a8a, 0xe0b040, 0x46f2e2, 'alas'),
  /* los ??? tienen formas únicas, que no comparten con ningún otro pico */
  XP('x-prisma', 'Abanico Prisma', 'u-prisma', 7, 0xffffff, 0xff5cf0, 0x34c6ff), XP('x-arcoiris', 'Cetro Arcoíris', 'u-arcoiris', 7, 0xffffff, 0xff5c5c, 0x5cff9a),
  XP('x-holograma', 'Mazo Holograma', 'u-holograma', 7, 0x0a2a3a, 0x46f2e2, 0xffffff), XP('x-infinito', 'Báculo Infinito', 'u-infinito', 7, 0x2a1a4a, 0xffd23f, 0xb48aff),
  XP('x-caleidoscopio', 'Estrella Caleidoscopio', 'u-caleido', 7, 0x1a1a1a, 0xff9a2a, 0x5cd8ff),
  XP('x-hacha-espacio', 'Hacha Espacio-Temporal', 'u-espacio', 7, 0x14102a, 0x6a3ab8, 0x46f2e2),
);
/* Lanza Serpiente: épica, se compra en la tienda */
PICKS.push({ id: 'lanza-serpiente', name: 'Lanza Serpiente', shape: 'lanza-serpiente', rar: 3, price: Math.round(RARS[3].price * 0.4 / 50) * 50, h: 0x2f7a3a, m: 0x4fae4a, a: 0xe0b040, glow: true, glowHead: false, rainbow: false });
for (const pk of PICKS) { pk.pow = PICK_POWER[pk.rar]; pk.size = PICK_SIZE[pk.rar]; }
export const pickById = (id) => PICKS.find((p) => p.id === id) || PICKS[0];
export const randomPick = () => { const L = PICKS.filter((p) => !p.only); return L[(Math.random() * L.length) | 0]; };
export function grantPick(id) { load(); if (!W.picks.includes(id)) { W.picks.push(id); save(); return true; } return false; }
export const SHOP_COUNT = AVATARS.filter((a) => a.price > 0).length;

/* ---------- monedero ---------- */
const KEY0 = 'eco-wallet-v1';
let KEY = KEY0;
let W = null;
function norm(w) {
  if (!w || typeof w.coins !== 'number') w = { coins: 300, owned: ['base'], eq: 'base', games: 0 };
  if (!Array.isArray(w.owned)) w.owned = ['base'];
  if (!w.owned.includes('base')) w.owned.push('base');
  if (!w.eq || !w.owned.includes(w.eq)) w.eq = 'base';
  if (!Array.isArray(w.emotes)) w.emotes = ['saludo'];
  if (!w.emote || !w.emotes.includes(w.emote)) w.emote = 'saludo';
  if (!Array.isArray(w.picks)) w.picks = [PICKS[0].id];
  if (!w.pick || !w.picks.includes(w.pick)) w.pick = PICKS[0].id;
  return w;
}
function load() {
  if (W) return W;
  let w = null;
  try { w = JSON.parse(localStorage.getItem(KEY)); } catch (e) { w = null; }
  W = norm(w);
  return W;
}
/* la nube escucha los cambios del monedero para guardarlos en la cuenta */
const onChange = [];
let mute = false;
export function onWalletChange(fn) { onChange.push(fn); }
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(W)); } catch (e) { /* sin almacenamiento: se pierde al cerrar */ }
  if (!mute) for (const fn of onChange) fn();
}
function quietSave() { mute = true; save(); mute = false; }
export const exportWallet = () => JSON.parse(JSON.stringify(load()));
/* cada perfil del dispositivo tiene su propio monedero; el primero hereda lo que se jugó como invitado */
export function useProfile(id, inheritGuest = false) {
  const key = id ? `${KEY0}:${id}` : KEY0;
  if (inheritGuest && id) { try { if (!localStorage.getItem(key)) { const g = localStorage.getItem(KEY0); if (g) localStorage.setItem(key, g); } } catch (e) { /* sin almacenamiento */ } }
  KEY = key; W = null; load(); quietSave();
  return W;
}
export function replaceWallet(w) { W = norm(w ? JSON.parse(JSON.stringify(w)) : null); quietSave(); return W; }
export function setCoins(n) { load().coins = Math.max(0, Math.round(n)); quietSave(); return W.coins; }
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
export function buyPick(id) { const p = pickById(id); load(); if (W.picks.includes(id) || W.coins < p.price) return false; W.coins -= p.price; W.picks.push(id); W.pick = id; save(); return true; }
export function equipPick(id) { load(); if (!W.picks.includes(id)) return false; W.pick = id; save(); return true; }
export const equippedPick = () => pickById(load().pick);
/* ---------- misiones del día: 3 por día, dan monedas ---------- */
const MISSION_POOL = [
  { id: 'cofres', t: 'Abrí 6 cofres', k: 'chests', n: 6, r: 250 }, { id: 'objetos', t: 'Usá 10 objetos', k: 'gadgets', n: 10, r: 250 },
  { id: 'partidas', t: 'Jugá 3 partidas', k: 'games', n: 3, r: 300 }, { id: 'top10', t: 'Terminá entre los 10 primeros', k: 'top10', n: 1, r: 350 },
  { id: 'monedas', t: 'Juntá 60 monedas en partidas', k: 'coins', n: 60, r: 250 }, { id: 'corona', t: 'Jugá una partida de La Corona', k: 'm_corona', n: 1, r: 200 },
  { id: 'congelados', t: 'Jugá una partida de Mancha Congelada', k: 'm_congelados', n: 1, r: 200 }, { id: 'esc', t: 'Jugá al Escondite', k: 'm_esc', n: 1, r: 200 },
  { id: 'lava', t: 'Jugá a El Piso es Lava', k: 'm_lava', n: 1, r: 200 }, { id: 'papa', t: 'Jugá a Papa Caliente', k: 'm_papa', n: 1, r: 200 },
  { id: 'bandera', t: 'Jugá a Atrapá la Bandera', k: 'm_bandera', n: 1, r: 200 }, { id: 'estrellas', t: 'Jugá a Lluvia de Estrellas', k: 'm_estrellas', n: 1, r: 200 }, { id: 'ganar', t: 'Ganá una partida', k: 'win', n: 1, r: 500 },
  { id: 'luzroja', t: 'Jugá a Luz Roja, Luz Verde', k: 'm_luzroja', n: 1, r: 200 }, { id: 'pintura', t: 'Jugá a Pintura en Equipos', k: 'm_pintura', n: 1, r: 200 },
  { id: 'futbol', t: 'Jugá un partido de Fútbol de Ecos', k: 'm_futbol', n: 1, r: 200 }, { id: 'gigantes', t: 'Jugá a Escapá de los Gigantes', k: 'm_gigantes', n: 1, r: 200 },
  { id: 'cazacofres', t: 'Jugá a Cazadores de Cofres', k: 'm_cazacofres', n: 1, r: 200 },
  { id: 'tocar', t: 'Tocá, congelá o empujá a 8 jugadores', k: 'tags', n: 8, r: 300 }, { id: 'construir', t: 'Construí 10 piezas', k: 'builds', n: 10, r: 250 },
];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function missions() {
  load();
  if (!W.mis || W.mis.day !== today()) {
    const pool = MISSION_POOL.slice().sort(() => Math.random() - 0.5).slice(0, 3);
    W.mis = { day: today(), list: pool.map((m) => ({ id: m.id, p: 0, done: false })) }; save();
  }
  return W.mis.list.map((x) => ({ ...MISSION_POOL.find((m) => m.id === x.id), p: x.p, done: x.done }));
}
/* ev: { mode, chests, gadgets, coins, tags, builds, place, win } → misiones completadas ahora */
export function missionProgress(ev) {
  missions();
  const got = [];
  for (const x of W.mis.list) {
    if (x.done) continue;
    const M = MISSION_POOL.find((m) => m.id === x.id); if (!M) continue;
    let add = 0;
    if (M.k === 'games') add = 1;
    else if (M.k === 'top10') add = ev.place && ev.place <= 10 ? 1 : 0;
    else if (M.k === 'win') add = ev.win ? 1 : 0;
    else if (M.k.startsWith('m_')) add = ev.mode === M.k.slice(2) ? 1 : 0;
    else add = ev[M.k] || 0;
    x.p = Math.min(M.n, x.p + add);
    if (x.p >= M.n) { x.done = true; W.coins += M.r; got.push(M); }
  }
  save();
  return got;
}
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
