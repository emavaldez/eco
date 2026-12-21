/* Escenarios de las pruebas cooperativas. Todas las cotas son locales a la sala.
   Los lotes estáticos comparten los materiales del mundo, los indicadores no. */
import * as THREE from 'three';

const cube = new THREE.BoxGeometry(1, 1, 1);
const post = new THREE.CylinderGeometry(1, 1, 1, 12);
const fruit = new THREE.SphereGeometry(1, 10, 6);
const shelf = new THREE.CylinderGeometry(0.91, 1.02, 1, 12, 2);
const points = shelf.attributes.position;
for (let i = 0; i < points.count; i++) {
  const x = points.getX(i), z = points.getZ(i);
  const r = 1 + Math.sin(x * 23 + z * 39) * 0.095;
  points.setXYZ(i, x * r, points.getY(i) + 0.068 * Math.sin(x * 12 - z * 14), z * r);
}
shelf.computeVertexNormals();
const sphere = new THREE.SphereGeometry(1, 16, 9);
const leaf = (() => {
  const geo = new THREE.BufferGeometry();
  const pos = [], index = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5, width = Math.pow(Math.sin(t * Math.PI), 0.82) * (0.46 + 0.44 * t);
    for (const side of [-1, 0, 1]) {
      pos.push(width * side, Math.sin(t * 2.6) * 0.23 - Math.abs(side) * width * 0.30, t);
    }
    if (i === 0) continue;
    for (let j = 0; j < 2; j++) {
      const k = (i - 1) * 3 + j;
      index.push(k, k + 3, k + 1, k + 1, k + 3, k + 4);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
})();
const vec = (a) => new THREE.Vector3(...a);
const up = new THREE.Vector3(0, 1, 0);
const iron = 0x253f42, cream = 0xe9e2c8, rust = 0xb2562f, ochre = 0xf6aa29;
const mint = 0x4eedbd, blue = 0x398de5;
const rand = (k) => THREE.MathUtils.euclideanModulo(Math.sin(k * 43.132) * 4913.7, 1);

export function buildCourse(stage, { Batch, mtx, M, T }) {
  const root = new THREE.Group();
  root.name = 'Eco · ' + stage.setting;
  const batches = new Map(), local = new Set(), anchor = { x: 0, z: 0 };
  const keep = (o) => { local.add(o); return o; };
  const steel = keep(new THREE.MeshStandardMaterial({
    map: T.metal.map, normalMap: T.metal.nmap, normalScale: new THREE.Vector2(0.28, 0.28),
    vertexColors: true, roughness: 0.53, metalness: 0.46,
  }));
  function add(mat, geo, matrix, color) {
    if (!batches.has(mat)) batches.set(mat, new Batch(mat, { cast: !mat.transparent && mat !== M.glowV }));
    batches.get(mat).add(geo, matrix, color, mat.map ? (mat === M.wood ? 0.69 : 0.28) : 0, anchor);
  }
  function box(mat, x, y, z, w, h, d, color, ry = 0) {
    add(mat, cube, mtx(x, y, z, 0, ry, 0, w, h, d), color);
  }
  function beam(a, b, r, color, mat = steel) {
    const p = vec(a), q = vec(b), axis = q.clone().sub(p);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, axis.clone().normalize());
    add(mat, post, new THREE.Matrix4().compose(p.lerp(q, 0.5), rotation, new THREE.Vector3(r, axis.length(), r)), color);
  }
  function mesh(geo, mat, x, y, z) {
    const obj = new THREE.Mesh(keep(geo), mat);
    obj.position.set(x, y, z);
    root.add(obj);
    return obj;
  }
  function sign(text, x, y, z, width, accent = cream, ground = false, numbered = false) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = numbered ? 512 : 120;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#15292e'; ctx.fillRect(0, 0, 512, c.height);
    ctx.strokeStyle = ctx.fillStyle = '#' + accent.toString(16).padStart(6, '0');
    ctx.lineWidth = 5; ctx.strokeRect(7, 7, 498, c.height - 14);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = numbered ? '900 384px system-ui,sans-serif' : '900 64px system-ui,sans-serif';
    ctx.fillText(text, 256, c.height / 2, 468);
    const tex = keep(new THREE.CanvasTexture(c)); tex.colorSpace = THREE.SRGBColorSpace;
    const panel = mesh(new THREE.PlaneGeometry(width, width * c.height / 512),
      keep(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), x, y, z);
    if (ground) panel.rotation.x = -Math.PI / 2;
  }
  function slab(z0, z1, y, mat, color) {
    // Perfiles perimetrales y canales laterales, fuera de los recorridos.
    for (const side of [-1, 1]) {
      const mid = (z0 + z1) / 2, length = z1 - z0;
      box(steel, side * 11.04, y - 0.11, mid, 0.18, 0.245, length, iron);
      box(steel, side * 10.49, y + 0.004, mid, 0.29, 0.008, length, 0x202524);
      for (let z = z0 + 0.08; z < z1; z += 0.15)
        box(steel, side * 10.49, y + 0.011, z, 0.3, 0.02, 0.063, 0x999e99);
    }
    box(M.concrete, 0, y - 0.37, (z0 + z1) / 2, 22.45, 0.56, z1 - z0, 0x554e45);
    if (mat === M.wood) {
      const pitch = 22 / 60;
      for (let i = 0; i < 60; i++) {
        let a = z0, b = z0 + 1.94 + rand(i) * 3.16;
        while (a < z1) {
          if (b > z1 - 0.46) b = z1;
          const shade = new THREE.Color(color).multiplyScalar(0.68 + 0.46 * rand(i * 26 + a));
          const x = (i - 29.5) * pitch;
          // La veta del atlas sigue Z y hay cuatro tablas por repetición.
          if (!batches.has(mat)) batches.set(mat, new Batch(mat));
          batches.get(mat).add(cube, mtx(x, y - 0.051, (a + b) / 2, 0, 0, 0, pitch - 0.012, 0.102, b - a - 0.016), shade, 0.25 / pitch, anchor);
          a = b; b += 4.35 + 1.32 * rand(i + a * 18);
        }
      }
      return;
    }
    const rows = Math.ceil((z1 - z0) / 3.4);
    const len = (z1 - z0) / rows, cols = 7;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const shade = new THREE.Color(color).multiplyScalar(0.80 + 0.32 * rand(i * 13 + j));
      box(mat, ((j + 0.5) / cols - 0.5) * 22, y - 0.052, z0 + (i + 0.5) * len,
        22 / cols - 0.018, 0.104, len - 0.021, shade);
    }
  }
  function rails(z0, z1, y, color) {
    for (const x of [-10.94, 10.94]) {
      const count = Math.ceil((z1 - z0) / 2.8);
      for (let i = 0; i <= count; i++) {
        const z = z0 + (z1 - z0) * i / count;
        box(steel, x, y + 0.55, z, 0.11, 1.1, 0.11, iron);
        box(steel, x, y + 0.06, z, 0.29, 0.12, 0.29, iron);
      }
      for (const h of [0.48, 1.10]) beam([x, y + h, z0], [x, y + h, z1], 0.056, color);
    }
  }
  function indicator(x, y, z, r, initial) {
    const mat = keep(new THREE.MeshBasicMaterial({ color: initial, toneMapped: false }));
    mesh(new THREE.TorusGeometry(r, 0.063, 7, 52), mat, x, y + 0.061, z).rotation.x = Math.PI / 2;
    return mat;
  }
  function disk(x, z, r, color, label) {
    add(steel, post, mtx(x, 0.018, z, 0, 0, 0, r, 0.036, r), 0x304245);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      box(M.paintFlat, x + Math.sin(a) * (r - 0.2), 0.045, z + Math.cos(a) * (r - 0.2), 0.13, 0.012, 0.20, color, a);
    }
    if (label.length === 1) {
      sign(label, x, 0.064, z, r * 1.12, color, true, true);
      // El número vertical queda visible desde el otro extremo de la nave.
      const edge = x + Math.sign(x) * (r + 0.16);
      box(steel, edge, 0.58, z, 0.085, 1.16, 0.085, iron);
      box(steel, edge, 1.12, z - 0.01, 0.96, 0.96, 0.11, iron);
      sign(label, edge, 1.12, z + 0.051, 0.89, color, false, true);
    } else sign(label, x, 0.064, z, r * 1.48, color, true);
    return indicator(x, 0, z, r - 0.065, color);
  }

  const lift = stage.kind === 'lift', bridge = stage.kind === 'bridge';
  const signalPairs = [];
  let plate, walkway, rotor, water;
  const [gx, gz] = stage.goal, gy = lift ? stage.platformH : 0;
  const [sx, sz] = stage.start;
  const accent = lift ? rust : bridge ? ochre : 0x39866c;
  const variant = [...stage.setting].reduce((n, c) => n + c.charCodeAt(0), 0);
  const side = gx > 0 ? -1 : 1;

  function outcrop(x, y, z, width, height, depth, k) {
    const layers = height > 3 ? 5 : 2;
    const rise = Math.min(10.5, height * 0.85) / layers;
    for (let j = 0; j < layers; j++) {
      const size = 1.07 - 0.065 * j + rand(k * 19 + j) * 0.11;
      const shade = new THREE.Color(stage.setting === 'cantera' ? 0xc78f6e : 0x99978b);
      shade.multiplyScalar(0.64 + rand(k * 10 + j) * 0.55);
      add(M.rock, shelf, mtx(x, y + (j + 0.34) * rise, z, 0.033, rand(k) * 2, 0.042,
        width * size, rise * 1.15, depth * size), shade);
    }
  }
  function lighthouse(x, z) {
    outcrop(x, -2, z, 12, 7, 11, 2);
    for (let i = 0; i < 6; i++) add(M.plaster, new THREE.CylinderGeometry(2.4 - i * 0.14, 2.54 - i * 0.14, 2.4, 28),
      mtx(x, 4.1 + i * 2.4, z), i % 2 ? 0xad3d2a : cream);
    beam([x, 17.2, z], [x, 17.62, z], 2.45, iron);
    beam([x, 17.6, z], [x, 20.05, z], 1.5, 0xffda86, M.glowV);
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      box(M.paintFlat, x + 1.5 * Math.sin(a), 18.82, z + 1.5 * Math.cos(a), 0.13, 2.45, 0.13, iron);
    }
    add(M.paintFlat, new THREE.ConeGeometry(2.35, 1.68, 20), mtx(x, 20.87, z), rust);
    beam([x, 21.35, z], [x, 23.24, z], 0.07, iron);
  }
  function crane(x, z, height) {
    const dir = -Math.sign(x);
    const paint = stage.setting === 'grua' ? 0xc64223 : 0xd38e21;
    for (const dx of [-1.32, 1.32]) {
      box(M.paintFlat, x + dx, height / 2 - 2, z, 0.36, height + 4, 1.5, paint);
      for (let y = 0; y < height - 2; y += 5) beam([x + dx, y, z], [x - dx, y + 5, z], 0.115, paint);
    }
    const end = x + dir * 15;
    for (const y of [height, height + 1.6]) box(M.paintFlat, x + dir * 4.8, y, z, 21, 0.25, 1.48, paint);
    for (let j = -5; j < 15; j++) beam([x + dir * j, height, z + 0.66], [x + dir * (j + 1), height + 1.6, z + 0.66], 0.086, paint);
    beam([x, height + 1.6, z], [x, height + 5.7, z], 0.23, paint);
    beam([x, height + 5.7, z], [end, height + 1.6, z], 0.054, iron);
    box(M.paintFlat, x - dir * 4.3, height - 1, z, 3.2, 2.25, 2.5, iron);
    for (const dx of [-0.24, 0.24]) beam([end + dx, height, z], [end + dx, height - 6, z], 0.034, iron);
    box(M.paintFlat, end, height - 6, z, 1, 1.2, 0.65, paint);
  }
  function turbine(x, z, h) {
    add(M.paintFlat, new THREE.CylinderGeometry(0.38, 0.78, h + 4, 14), mtx(x, h / 2 - 2, z), cream);
    rotor = new THREE.Group(); rotor.position.set(x, h, z + 1.18); root.add(rotor);
    const blade = keep(new THREE.ConeGeometry(0.49, 11, 7));
    const mat = keep(new THREE.MeshStandardMaterial({ color: cream }));
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(blade, mat);
      b.position.y = 5.7; b.scale.z = 0.44;
      b.rotation.z = i * 2 * Math.PI / 3;
      b.position.applyAxisAngle(new THREE.Vector3(0, 0, 1), b.rotation.z); rotor.add(b);
    }
    add(M.paintFlat, sphere, mtx(x, h, z + 0.7, 0, 0, 0, 0.9, 0.9, 1.66), cream);
  }
  if (lift) {
    const z = stage.platformZ, h = stage.platformH, faro = stage.setting === 'faro';
    slab(z, 13.1, 0, faro ? M.wood : M.concrete, faro ? 0xffdfb5 : 0xc9c7b4);
    slab(-15, z, h, M.concrete, 0xd2c8ac);
    rails(z, 13, 0, iron); rails(-15, z, h, iron);
    box(M.rock, 0, h / 2 - 0.27, z - 6.5, 22, h - 0.52, 13, 0x847766);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 12; i++) {
      const width = 22 / 11;
      const x = -11 + i * width + (j % 2 ? 0.5 : 0);
      const shade = new THREE.Color(faro ? 0xa49782 : 0x746357).multiplyScalar(0.79 + 0.5 * rand(i * 11 + j));
      box(M.rock, x, (j + 0.5) * h / 3 - 0.06, z - 0.16, width - 0.02, h / 3 - 0.023, 0.35, shade);
    }
    // Contrafuertes de la escollera con placas de anclaje.
    for (const x of [-10, -6, -2, 2, 6, 10]) {
      box(M.concrete, x, h / 2 - 0.08, z + 0.012, 0.46, h - 0.16, 0.19, 0xb4ad9d);
      for (const y of [0.41, h - 0.54]) {
        box(steel, x, y, z + 0.109, 0.33, 0.34, 0.048, iron);
        beam([x, y, z + 0.125], [x, y, z + 0.19], 0.082, 0xaca697);
      }
    }
    box(M.concrete, 0, 0.095, z + 0.025, 22, 0.19, 0.18, 0x978e80);
    const [px, pz] = stage.plate;
    box(M.paintFlat, 0, h - 0.093, z + 0.04, 22, 0.18, 0.12, iron);
    for (let i = -10; i <= 10; i++) box(M.paintFlat, i, h - 0.093, z + 0.108, 0.66, 0.14, 0.026, ochre);
    for (const dx of [-1.91, 1.91]) beam([px + dx, 0, z + 0.08], [px + dx, h, z + 0.08], 0.081, ochre);
    sign('↑ SUBÍ AL ECO', px, 1.66, z + 0.136, 3.55, ochre);
    plate = disk(px, pz, stage.plateRadius || 1.45, ochre, 'ECO');
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1;
      outcrop(s * (16 + rand(i) * 4), -4.5, -15 + i * 2, 4.7, 5 + rand(i + variant) * (faro ? 5 : 13), 4, i);
    }
    if (faro) lighthouse(16 * side, -40);
    else {
      turbine(-16 * side, -24, 16);
      for (let i = 0; i < 8; i++) outcrop(-31 + i * 9, -4, -31, 9, 6 + rand(i) * 9, 8, i * 8);
    }
  } else if (bridge) {
    const near = stage.nearBank, far = stage.farBank, x = stage.routeX, quarry = stage.setting === 'cantera';
    const floor = quarry ? M.rock : M.wood;
    slab(near, 13.1, 0, floor, 0xead9b6); slab(-15, far, 0, floor, 0xead9b6);
    const length = near - far;
    for (const bank of [near, far]) {
      const dir = bank === near ? 1 : -1;
      rails(dir > 0 ? near : -15, dir > 0 ? 13 : far, 0, ochre);
      box(M.concrete, 0, -2.36, bank + 0.37 * dir, 22, 4.5, 0.79, 0x726c62);
      for (let i = -10; i <= 10; i++) {
        box(M.paintFlat, i, 0.009, bank + 0.24 * dir, 0.58, 0.018, 0.28, ochre, 0.36);
        if (i % 2 === 0) box(M.paintFlat, i, -1.66, bank, 0.21, 3.17, 0.32, iron);
      }
    }
    walkway = new THREE.Group(); root.add(walkway);
    const boards = new Batch(M.wood);
    const n = Math.ceil(length / 0.43);
    // La veta longitudinal de cada tablón cruza el canal de lado a lado.
    const plank = keep(cube.clone()), uv = plank.attributes.uv;
    for (let i = 0; i < n; i++) {
      const z = far + (i + 0.5) * length / n;
      for (let j = 0; j < uv.count; j++) {
        const pos = plank.attributes.position;
        uv.setXY(j, ((i % 4) + 0.5 + pos.getZ(j) * 0.97) / 4, pos.getX(j) + rand(i));
      }
      boards.add(plank, mtx(x, -0.085, z, 0, 0, 0, 2.5, 0.17, length / n - 0.016),
        new THREE.Color(0xffe1af).multiplyScalar(0.72 + 0.36 * rand(i)), 0, anchor);
    }
    for (const dx of [-1.08, 1.08])
      boards.add(cube, mtx(x + dx, -0.27, (near + far) / 2, 0, 0, 0, 0.23, 0.21, length + 0.42), 0x967b69, 0.69, anchor);
    boards.build(walkway); local.add(boards);
    for (const bank of [near, far]) {
      const dir = bank === near ? 1 : -1;
      box(steel, 0, -0.14, bank, 22, 0.24, 0.17, iron);
      if (quarry) continue;
      for (const x of [-9, -6, 6, 9]) {
        const z = bank + dir * 0.71;
        box(steel, x, 0.059, z, 0.73, 0.115, 0.58, iron);
        beam([x, 0.11, z], [x, 0.51, z], 0.169, iron);
        beam([x, 0.47, z], [x, 0.57, z], 0.248, ochre);
      }
    }
    if (quarry) {
      box(M.rock, 0, -4.1, 0, 70, 0.28, 60, 0x514139);
      for (let i = 0; i < 32; i++) outcrop(rand(i + 7) * 34 - 17, -4.3, far + length * rand(i), 2.8, 1.9, 2.4, i);
      for (let i = 0; i < 15; i++) outcrop(i % 2 ? -19 : 19, -4, i * 2 - 18, 7, 6 + rand(i * 2) * 10, 7, i);
      crane(-side * 17, -22, 14);
    } else {
      const ripples = keep(T.water.nmap.clone());
      ripples.repeat.set(13, 12); ripples.needsUpdate = true;
      const waves = keep(new THREE.MeshStandardMaterial({ color: 0x206568, roughness: 0.21, metalness: 0.19, normalMap: ripples, normalScale: new THREE.Vector2(0.28, 0.28) }));
      water = mesh(new THREE.PlaneGeometry(150, 140, 76, 72), waves, 0, -3.15, 0);
      water.rotation.x = -Math.PI / 2;
      waves.onBeforeCompile = (sh) => {
        sh.uniforms.uFlow = water.userData.clock;
        sh.vertexShader = 'uniform float uFlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.z = 0.082 * sin(position.x * 1.2 + uFlow) + 0.055 * sin(position.y * 1.25 - uFlow * 1.8);`);
      };
      water.userData.clock = { value: 0 };
      for (const x of [-16, 16]) {
        box(M.concrete, x, -1, -1, 6, 5, 48, 0xaba799);
        for (let i = 0; i < 7; i++) {
          box(M.concrete, x, 1.8, -20 + 5 * i, 6.9, 4.8, 1.26, 0xb7afa4);
          beam([x, 4.6, -20 + 5 * i], [x, 4.6, -15 + 5 * i], 0.45, rust);
        }
      }
      crane(15 * side, -19, 11);
      turbine(-23 * side, -33, 16);
    }
    sign('MUELLE', x, 0.022, near + 0.99, 2.8, ochre, true);
    if (stage.recordGoal) plate = disk(...stage.recordGoal, 1.6, ochre, 'BALIZA');
  } else {
    const garden = stage.setting === 'invernadero';
    slab(-15, 13.1, 0, garden ? M.wood : M.concrete, garden ? 0xdac8ab : 0xaaa99e);
    rails(-15, 13, 0, garden ? iron : ochre);
    for (let z = -16; z < 14; z += 5) {
      for (const s of [-1, 1]) {
        const x = s * 11.72;
        box(M.paintFlat, x, 4, z, 0.33, 8.4, 0.38, iron);
        beam([x, 8, z], [0, garden ? 12 : 9.5, z], 0.18, iron);
        beam([x, 5.6, z], [x * 0.70, 8, z], 0.11, iron);
        beam([x, 8, z], [x, 8, Math.min(15, z + 5)], 0.134, iron);
      }
      beam([-11.7, 8, z], [11.7, 8, z], 0.105, iron);
      box(M.glowV, 0, 7.85, z, 4.5, 0.075, 0.32, 0xffefc2);
    }
    // Carpintería del testero, lucernarios y zócalo de la nave.
    for (let i = -4; i <= 4; i++) {
      const x = i * 2.92;
      box(steel, x, 4, -15.77, 0.13, 8, 0.17, iron);
      if (i === 4) continue;
      box(M.glassT, x + 1.46, garden ? 4 : 6.4, -15.86, 2.91, garden ? 8 : 3.2, 0.045, cream);
    }
    for (const y of [2.4, 4.8, 6.4, 8]) box(steel, 0, y, -15.75, 23.45, 0.112, 0.21, iron);
    for (const s of [-1, 1]) {
      box(M.concrete, s * 11.64, -0.29, -1, 1.2, 0.63, 30, 0xb9b7a8);
      for (let k = 1; k <= 4; k++) {
        const t = k / 4;
        box(steel, s * 11.72 * t, 8 + (garden ? 4 : 1.5) * (1 - t), -1, 0.14, 0.2, 30, iron);
      }
      if (!garden) {
        add(steel, cube, mtx(s * 5.86, 9, -1, 0, 0, -s * 0.127, 11.84, 0.1, 30), 0x8e918e);
        box(M.glassT, s * 11.76, 6.62, -1, 0.07, 2.74, 30, cream);
      }
    }
    if (garden) {
      const foliage = keep(new THREE.MeshStandardMaterial({
        vertexColors: true, side: THREE.DoubleSide, roughness: 0.76, envMapIntensity: 0.48,
      }));
      const greens = [0x456734, 0x567a38, 0x708346, 0x3c5e3e, 0x7c8a49];
      function rosette(x, y, z, size, seed) {
        for (let j = 0; j < 11; j++) {
          const angle = j * 2.4 + rand(seed) * 2.6;
          const height = 0.20 + rand(seed + j * 8) * 0.61;
          const length = size * (0.61 + rand(seed + j * 3) * 0.48);
          const transform = mtx(x, y + j * 0.017, z, 0, angle);
          transform.multiply(mtx(0, 0, 0, -height, 0, 0.17 * Math.sin(j), size * 0.67, size, length));
          add(foliage, leaf, transform, greens[(j + seed) % greens.length]);
        }
      }
      for (const s of [-1, 1]) {
        add(M.glassT, cube, mtx(s * 5.86, 10, -1, 0, 0, -s * 0.33, 12.34, 0.065, 30), cream);
        for (let z = -15; z < 13; z += 2.5) {
          box(M.paintFlat, s * 11.71, 4, z, 0.055, 8, 0.065, iron);
          box(M.glassT, s * 11.75, 4.72, z + 1.25, 0.04, 6.30, 2.445, cream);
        }
        box(M.hbrick, s * 11.35, 0.37, -1, 0.24, 0.75, 30, 0xc9b19b);
        box(M.hbrick, s * 14.66, 0.37, -1, 0.24, 0.75, 30, 0xc9b19b);
        box(M.rock, s * 13, 0.62, -1, 3.18, 0.14, 29.8, 0x5d4835);
        beam([s * 12.02, 0.75, -15], [s * 12.02, 0.75, 13.5], 0.032, 0x303a32);
        for (let i = 0; i < 14; i++) {
          const x = s * (12.9 + 0.5 * rand(i)), z = 12.5 - 2.02 * i;
          const h = 1.8 + 4.8 * rand(i + s * 5);
          rosette(x - s * 0.52, 0.71, z, 1.04, i + 14);
          for (let j = 0; j < 6; j++) {
            const a = j * 2.4;
            const xFruit = s * 12.39 + Math.sin(a) * 0.40, zFruit = z + Math.cos(a) * 0.53;
            const fruitY = 1.11 + rand(i + j) * 0.35;
            add(M.paintFlat, fruit, mtx(xFruit, fruitY, zFruit, a, a, 0.15, 0.078, 0.098, 0.083),
              i % 2 ? 0x9b3e2d : 0xbd862b);
          }
          beam([x, 0.69, z], [x, h, z], 0.076, 0x694a35, M.bark);
          for (let j = 0; j < 4; j++)
            rosette(x, h - j * 0.32, z, 0.72 + j * 0.095, i + j);
        }
      }
      // La cabecera acristalada deja ver el paisaje detrás de la meta.
      for (const x of [-10, -7, -4, 4, 7, 10]) {
        box(M.hbrick, x, 0.38, -15, 2.94, 0.77, 0.8, cream);
        for (let i = 0; i < 8; i++) {
          const a = i * 2.4;
          const plantX = x + Math.sin(a) * 0.9;
          const height = 1.13 + rand(i + x) * 0.76;
          beam([plantX, 0.76, -15], [plantX, height, -15], 0.024, 0x4b5e37, M.bark);
          rosette(plantX, height, -15, 0.48 + rand(i - x) * 0.10, i);
        }
      }
    } else {
      for (const s of [-1, 1]) {
        box(M.hbrick, 5.93 * s, 2.29, -15.48, 11.86, 5, 0.56, cream);
        for (const x of [4.3 * s, 8.6 * s]) {
          box(steel, x, 2.14, -15.01, 3.12, 4.28, 0.51, iron);
          for (let j = 0; j < 17; j++)
            box(steel, x, 0.46 + j * 0.22, -14.71, 2.85, 0.115, 0.22, 0x899491);
          box(M.concrete, x, 0.17, -14.94, 3.37, 0.34, 0.95, 0x979792);
        }
        box(M.hbrick, 12 * s, 2.4, -1, 0.62, 5.7, 31, cream);
        for (const y of [1.15, 2.25, 3.35]) {
          beam([s * 11.58, y, -16], [s * 11.58, y, 13], 0.36, y > 3 ? rust : 0x739598);
          for (let z = -16; z <= 13; z += 3.8) beam([s * 11.58, y, z], [s * 11.58, y, z + 0.15], 0.43, iron);
        }
        for (let z = -19; z <= 10; z += 10) {
          beam([16 * s, -3, z], [16 * s, 11, z], 2.4, 0xc4bca7);
          for (let y = 1; y < 11; y += 2) beam([16 * s, y, z], [16 * s, y + 0.15, z], 2.54, rust);
        }
      }
    }
    for (const [i, pair] of stage.pairs.entries()) {
      const station = (p, color) => disk(p.x, p.z, p.r, color, String(i + 1));
      signalPairs.push([station(pair.echo, ochre), station(pair.player, blue)]);
    }
  }

  // Meta abierta para cruzar en cualquier dirección.
  const finish = indicator(gx, gy, gz, stage.goalRadius || 1.6, mint);
  for (const dx of [-1.72, 1.72]) {
    box(steel, gx + dx, gy + 0.19, gz, 0.39, 0.38, 0.39, iron);
    box(steel, gx + dx, gy + 1.75, gz, 0.17, 3.5, 0.17, iron);
    box(M.glowV, gx + dx, gy + 2.56, gz + 0.096, 0.09, 1.19, 0.04, mint);
  }
  box(M.paintFlat, gx, gy + 3.53, gz, 3.65, 0.7, 0.22, accent);
  sign('META', gx, gy + 3.53, gz + 0.125, 2.76, mint);
  sign('INICIO', sx, 0.012, sz + 0.89, 2.37, cream, true);
  for (const batch of batches.values()) batch.build(root);
  return {
    root,
    update(dt, state) {
      const recording = state.phase === 'record';
      if (water) {
        water.userData.clock.value += dt;
        water.material.normalMap.offset.y += dt * 0.028;
      }
      if (rotor) rotor.rotation.z -= dt * 0.37;
      if (walkway) walkway.visible = recording;
      if (plate) plate.color.setHex(state.pressed || state.riding ? mint : ochre);
      finish.color.setHex(state.armed || state.phase === 'won' ? mint : 0x78a6a2);
      signalPairs.forEach(([echo, runner], i) => {
        echo.color.setHex((recording ? state.recordPair : state.synced) > i ? mint : ochre);
        runner.color.setHex(state.synced > i ? mint : blue);
      });
    },
    dispose() {
      root.removeFromParent();
      for (const batch of batches.values()) batch.dispose();
      for (const item of local) item.dispose();
    },
  };
}
