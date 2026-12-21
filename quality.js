// Las pistas del navegador sólo eligen el punto de partida. La cadencia real
// manda después, incluso si el equipo no informa su memoria o sus núcleos.
export function initialQuality(device, gpu) {
  if (device.deviceMemory <= 4 || device.hardwareConcurrency <= 4 ||
      gpu.maxTextureSize <= 4096 || gpu.maxSamples < 4) return 'baja';
  return 'media';
}

const levels = ['baja', 'media', 'alta'];
export class AutoQuality {
  constructor(initial) {
    this.level = levels.indexOf(initial);
    this.cooldown = 0;
    this.reset();
  }

  reset(scene = null) {
    this.scene = scene;
    this.warmup = 1.5;
    this.elapsed = this.frames = this.slow = this.fast = 0;
  }

  // dt sin el límite de la simulación ni los efectos de cámara lenta.
  sample(dt, scene) {
    if (scene !== this.scene) this.reset(scene);
    if (!scene || !(dt > 0)) return;
    // Un tirón de carga aislado no debe pesar más que varios cuadros lentos.
    dt = Math.min(dt, 0.125);
    if (this.warmup > 0) { this.warmup -= dt; return; }
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 1) return;

    const fps = this.frames / this.elapsed;
    this.elapsed = this.frames = 0;
    this.slow = fps < 38 ? this.slow + 1 : 0;
    this.fast = fps > 55 && !this.cooldown ? this.fast + 1 : 0;
    if (this.slow >= 2 && this.level > 0) {
      this.level--;
      // No volver a subir enseguida si el menú es más liviano que la partida.
      this.cooldown = 90;
    } else if (this.fast >= 12 && this.level < levels.length - 1) {
      this.level++;
    } else return;

    this.reset(scene);
    return levels[this.level];
  }
}
