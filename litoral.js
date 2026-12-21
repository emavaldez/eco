import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// La geometría y los materiales duran toda la sesión. Solo los buffers
// de instancias pertenecen al mundo activo y se descartan al cambiarlo.
const parts = [], fleets = new Set();
const view = new THREE.Frustum(), projection = new THREE.Matrix4();
const ball = new THREE.Sphere(new THREE.Vector3(), 2.9);
// Una huella común a todos los autos próximos. El centro representa la
// oclusión del chasis. Los cuatro lóbulos siguen los ejes y los neumáticos.
function contactShadow() {
  const w = 128, h = 64, pixels = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = Math.abs((i + .5) / w - .5) * 5.8, z = Math.abs((j + .5) / h - .5) * 3.2;
      const body = Math.exp(-((x / 2.08) ** 6 + (z / 1.01) ** 4));
      const wheel = Math.exp(-(((x - 1.345) / .37) ** 2 + ((z - .83) / .285) ** 2));
      pixels[(j * w + i) * 4 + 3] = 255 * Math.min(.91, .68 * body + .52 * wheel);
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const geometry = new THREE.PlaneGeometry(5.8, 3.2).rotateX(-Math.PI / 2).translate(0, .055, 0);
  const material = new THREE.MeshBasicMaterial({
    name: 'Contacto', map, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  return { geometry, material, near: true, tint: false };
}
export async function loadLitoral() {
  const { scene } = await new GLTFLoader().loadAsync(new URL('./assets/cars/litoral.glb', import.meta.url).href);
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { name, geometry, material } = mesh;
    if (material.transparent) {
      material.depthWrite = false;
      material.forceSinglePass = true;
    }
    const tint = material.name === 'Paint' || material.name === 'PaintFar';
    parts.push({ geometry, material, near: name.startsWith('Near_'), tint });
  });
  parts.push(contactShadow());
}

class Fleet {
  constructor() {
    this.cars = [];
    this.meshes = [];
    this.near = [];
    this.far = [];
  }
  add(matrix, color) {
    const item = { b: this, matrix, position: new THREE.Vector3().setFromMatrixPosition(matrix), color: new THREE.Color(color), removed: false };
    this.cars.push(item);
    return [item];
  }
  hide(item) { item.removed = true; }
  build(parent) {
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, this.cars.length);
      mesh.name = 'Litoral ' + (part.near ? 'cerca ' : 'lejos ') + part.material.name;
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      mesh.castShadow = !part.material.transparent;
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(mesh);
      parent.add(mesh);
    }
    fleets.add(this);
  }
  update(camera, scale) {
    // Autos estacionados. Evitar transferir las matrices y colores de nuevo
    // en cada cuadro cuando se conserva la misma selección visible.
    const { near, far } = this;
    let n = 0, f = 0, changed = false;
    for (const car of this.cars) {
      if (car.removed) continue;
      ball.center.copy(car.position).y += .75;
      const distance = ball.center.distanceTo(camera.position);
      if (distance > 260 * scale || !view.intersectsSphere(ball)) continue;
      // Usar umbrales distintos al acercarse y al alejarse para que la
      // cámara no alterne entre ambas carrocerías a cada paso.
      const limit = car.close === undefined ? 18 : car.close ? 20 : 17;
      const close = car.close = distance < limit;
      const list = close ? near : far, index = close ? n++ : f++;
      if (list[index] !== car) {
        list[index] = car;
        changed = true;
      }
    }
    if (!changed && near.length === n && far.length === f) return;
    near.length = n;
    far.length = f;
    this.meshes.forEach((mesh, i) => {
      const part = parts[i], list = part.near ? near : far;
      mesh.visible = list.length > 0;
      mesh.count = list.length;
      if (!mesh.visible) return;
      for (let j = 0; j < list.length; j++) {
        mesh.setMatrixAt(j, list[j].matrix);
        if (part.tint) mesh.setColorAt(j, list[j].color);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });
  }
  dispose() {
    fleets.delete(this);
    for (const m of this.meshes) m.dispose();
  }
}
/* un auto suelto (para disfrazarse de auto en el escondite): solo las piezas de cerca */
export function litoralGroup(color) {
  if (!parts.length) return null;
  const g = new THREE.Group();
  for (const part of parts) {
    if (!part.near) continue;
    let mat = part.material;
    if (part.tint) { mat = mat.clone(); mat.color = new THREE.Color(color); }
    const m = new THREE.Mesh(part.geometry, mat); m.castShadow = !mat.transparent; m.receiveShadow = true; g.add(m);
  }
  return g;
}
export function addLitoral(B, matrix, color) {
  if (!parts.length) return null;
  return (B.litoral ??= new Fleet()).add(matrix, color);
}
export function updateLitoral(camera, scale) {
  if (!fleets.size) return;
  camera.updateMatrixWorld();
  view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const fleet of fleets) fleet.update(camera, scale);
}
