// Cada modo arranca y corre 60 s de juego simulado (gancho window.__eco) sin un solo error en la consola.
// Hermética: three.js sale de node_modules (misma versión que el importmap) y las fuentes de Google se omiten.
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const THREE = 'https://cdn.jsdelivr.net/npm/three@0.187.0/';
const MODOS = ['br', 'esc', 'carrera', 'tesoro', 'lava'];

test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ body: '', contentType: 'text/css' }));
  await page.route(`${THREE}**`, (route) => {
    const ruta = new URL(route.request().url()).pathname.replace('/npm/three@0.187.0/', '');
    route.fulfill({ body: readFileSync(`node_modules/three/${ruta}`), contentType: 'text/javascript' });
  });
});

for (const modo of MODOS) {
  test(`modo ${modo}: 60 s sin errores en consola`, async ({ page }) => {
    const errores = [];
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    page.on('pageerror', (e) => errores.push(String(e)));
    await page.goto('/index.html');
    await page.waitForFunction(() => window.__eco && window.__eco.ready, null, { timeout: 120_000 });
    await page.evaluate((m) => {
      window.__eco.noAuto();
      window.__eco.setQuality('media');
      window.__eco.start(m);
      window.__eco.step(60);
      window.__eco.frame();
    }, modo);
    expect(await page.evaluate(() => window.__eco.mode)).toBe(modo);
    expect(errores, errores.join('\n')).toEqual([]);
  });
}
