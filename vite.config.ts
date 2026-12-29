import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// O GitHub Pages serve o jogo em /<nome-do-repositório>/.
const base = '/jump-geta-game/';

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      // A versão nova espera a pessoa. Quem registra e avisa é `src/engine/updates.ts`.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: 'Jump Geta!',
        short_name: 'Jump Geta',
        description: 'Corra, pule e bata o seu recorde.',
        lang: 'pt-BR',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#161b3d',
        theme_color: '#161b3d',
        categories: ['games'],
        icons: [
          { src: 'assets/images/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'assets/images/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'assets/images/icon-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      includeManifestIcons: false,
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,png,webp,mp3}'],
        // Quem usa estes é o sistema, na hora de instalar.
        globIgnores: ['**/icon-*.png'],
        // A trilha passa do limite padrão, de 2 MB. Sem ela, o jogo não abre direto sem internet.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Só o que o Vite gera, na raiz de `assets`, muda de nome quando muda. O padrão do plugin
        // inclui as subpastas, e um sprite trocado nunca chegaria a quem já jogou.
        dontCacheBustURLsMatching: /^assets\/[^/]+$/,
      },
    }),
  ],
  build: {
    // A arte dos painéis vai dentro do CSS: assim ela já está pronta na primeira pausa. Os outros
    // arquivos seguem a regra do Vite.
    assetsInlineLimit: (file) => (file.includes('/src/ui/') ? true : undefined),
  },
  test: { include: ['tests/**/*.test.ts'] },
});
