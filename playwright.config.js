import { defineConfig } from '@playwright/test';

// Las reglas de sesión del ROADMAP ("cero errores en consola", "probar los 5 modos") como prueba.
export default defineConfig({
  testDir: 'tests',
  timeout: 180_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1',
    url: 'http://127.0.0.1:4173/index.html',
    reuseExistingServer: true,
  },
});
