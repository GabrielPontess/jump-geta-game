import { defineConfig } from 'vitest/config';

export default defineConfig({
  // O GitHub Pages serve o jogo em /<nome-do-repositório>/.
  base: '/jump-geta-game/',
  build: {
    // A arte dos painéis vai dentro do CSS: assim ela já está pronta na primeira pausa. Os outros
    // arquivos seguem a regra do Vite.
    assetsInlineLimit: (file) => (file.includes('/src/ui/') ? true : undefined),
  },
  test: { include: ['tests/**/*.test.ts'] },
});
