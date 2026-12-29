import { defineConfig, devices } from '@playwright/test';

const url = 'http://localhost:4173/jump-geta-game/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Mais navegadores ao mesmo tempo disputam CPU e deixam o jogo lento durante o teste.
  workers: 3,
  // Em máquina ocupada, só abrir e fechar o navegador já passa de 10 s.
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  // O jogo só abre depois de baixar tudo, e a trilha demora em máquina carregada.
  expect: { timeout: 15_000 },
  // O service worker responderia no lugar da rede, que os testes controlam. `pwa.spec.ts` o liga.
  use: { baseURL: url, trace: 'retain-on-failure', serviceWorkers: 'block' },
  projects: [
    // Sem placa de vídeo, uma janela maior deixa o jogo lento. `screen.spec.ts` testa as maiores.
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 800, height: 600 } },
    },
    { name: 'celular', use: devices['Pixel 7'] },
  ],
  // Testa o build de verdade, no mesmo caminho do GitHub Pages.
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url,
    reuseExistingServer: false,
  },
});
