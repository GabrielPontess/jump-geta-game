import { expect, type Page } from '@playwright/test';
import { test } from './test';
import packageInfo from '../package.json' with { type: 'json' };

const stage = (page: Page) => page.locator('#stage');
const versionLink = (page: Page) => page.locator('#version');

async function open(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
}

/** Posição de cada um na tela, em pixels inteiros. */
function boxes(page: Page, selectors: string[]) {
  return page.evaluate(
    (all) =>
      all.map((selector) => {
        const found = document.querySelector(selector)?.getBoundingClientRect();
        if (!found?.width) throw new Error(`${selector} não está na tela.`);
        const { left, top, right, bottom } = found;
        return {
          left: Math.round(left),
          top: Math.round(top),
          right: Math.round(right),
          bottom: Math.round(bottom),
        };
      }),
    selectors,
  );
}

test('deitado, o jogo preenche a janela', async ({ page }) => {
  await open(page, 1600, 800);
  expect(await boxes(page, ['#game'])).toEqual([{ left: 0, top: 0, right: 1600, bottom: 800 }]);
});

test('em pé, o jogo vai de lado a lado, com o cenário em volta', async ({ page }) => {
  await open(page, 400, 860);
  expect(await boxes(page, ['#game'])).toEqual([{ left: 0, top: 240, right: 400, bottom: 540 }]);
  const scenery = await page.evaluate(
    () => getComputedStyle(document.body, '::before').backgroundImage,
  );
  expect(scenery).toContain('sky.png');
});

test('em pé, o jogo não sai do lugar quando termina de carregar', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 860 });
  // A trilha só baixa depois da primeira medida, que precisa ser da tela de carregamento.
  let finishLoading: () => void = () => undefined;
  const measured = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  await page.route('**/soundtrack-*.mp3', async (route) => {
    await measured;
    await route.continue();
  });
  await page.goto('./', { waitUntil: 'commit' });
  // O HTML aparece antes do CSS, que tira a margem padrão da página.
  await expect(page.locator('body')).toHaveCSS('margin', '0px');
  await expect(page.locator('#loading')).toBeVisible();
  const loading = await boxes(page, ['#stage']);
  finishLoading();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  expect(await boxes(page, ['#stage'])).toEqual(loading);
});

test('tudo cabe na tela de início em qualquer formato', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    localStorage.setItem('jump-geta:best', '12345');
  });
  await open(page, 1280, 720);
  // Como o Chrome avisa que dá para instalar.
  await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt')));
  await expect(page.locator('#install-open')).toBeVisible();
  const sizes = [
    [1920, 950],
    [2560, 700],
    [1000, 770],
    [900, 900],
    [800, 801],
    [600, 960],
    [320, 568],
    [360, 640],
    [390, 844],
    [740, 360],
    [640, 320],
    [568, 320],
  ] as const;
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const size = `${width}x${height}`;
    const overflow = await page.evaluate(() => {
      const { scrollWidth, scrollHeight } = document.documentElement;
      return scrollWidth > innerWidth || scrollHeight > innerHeight;
    });
    expect(overflow, size).toBe(false);

    const selectors = [
      ...['#game', '#guide-open', '#ranking-open'],
      ...['#best', '#mute', '#install-open', '#languages', '#version'],
    ];
    if (isMobile) selectors.push('#fullscreen');
    const found = await boxes(page, selectors);
    found.forEach(({ left, top, right, bottom }, i) => {
      const inside = left >= 0 && top >= 0 && right <= width && bottom <= height;
      expect(inside, `${selectors[i]} em ${size}`).toBe(true);
    });
    // Os dois botões do meio ficam centralizados juntos.
    const [game, guide, ranking] = found;
    if (!game || !guide || !ranking) throw new Error('Faltou medir um botão.');
    const off = guide.left + ranking.right - game.left - game.right;
    expect(Math.abs(off), `meio em ${size}`).toBeLessThanOrEqual(3);
    // A logo é desenhada no canvas: 310x268 no centro, a 24 do topo, em um jogo de 600 de altura.
    const unit = (game.bottom - game.top) / 600;
    const center = (game.left + game.right) / 2;
    const logo = {
      left: center - 155 * unit,
      top: game.top + 24 * unit,
      right: center + 155 * unit,
      bottom: game.top + 292 * unit,
    };
    // O primeiro é o próprio jogo, que fica por baixo dos outros.
    [...found.slice(1), logo].forEach((a, i, all) => {
      for (const b of all.slice(i + 1)) {
        const apart =
          a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        expect(apart, `sobreposição em ${size}: ${JSON.stringify([a, b])}`).toBe(true);
      }
    });
  }
});

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [740, 360],
] as const) {
  test(`tocar no meio da tela começa a partida: ${width}x${height}`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Só o toque é puxado para o botão mais perto.');
    await open(page, width, height);
    await page.locator('#game').tap();
    await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  });
}

test('a versão leva ao histórico, sem começar a partida', async ({ page, context }) => {
  // O teste não depende do GitHub.
  await context.route('https://github.com/**', (route) => route.fulfill({ body: 'histórico' }));
  await open(page, 1280, 720);
  await expect(versionLink(page)).toHaveText(`v${packageInfo.version}`);
  const opening = context.waitForEvent('page');
  await versionLink(page).click();
  expect((await opening).url()).toMatch(/jump-geta-game\/blob\/main\/CHANGELOG\.md$/);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');

  await page.bringToFront();
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(versionLink(page)).toBeHidden();
});
