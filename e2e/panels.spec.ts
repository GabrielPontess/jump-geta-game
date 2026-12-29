import { expect, type Page } from '@playwright/test';
import { test } from './test';

test.use({ nick: 'Raposa' });

const stage = (page: Page) => page.locator('#stage');
const pausePanel = (page: Page) => page.getByRole('region', { name: 'Pausa' });
const overPanel = (page: Page) => page.getByRole('region', { name: 'Fim de jogo' });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function open(page: Page): Promise<void> {
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
}

async function openPaused(page: Page): Promise<void> {
  await open(page);
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  // Alguns pontos, para haver o que reiniciar.
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyP');
  await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
}

/** Sem pular, a katana corta o primeiro obstáculo e o segundo encerra a partida. */
async function lose(page: Page): Promise<void> {
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver', { timeout: 15_000 });
}

test('Continuar volta para a mesma partida, depois da contagem', async ({ page }) => {
  await openPaused(page);
  await button(page, 'Continuar').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'resuming');
  await expect(pausePanel(page)).toBeHidden();
  await expect(page.locator('#status')).toHaveText('Partida retomada.', { timeout: 10_000 });
});

test('Reiniciar começa outra partida, sem contagem', async ({ page }) => {
  await openPaused(page);
  await button(page, 'Reiniciar').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(pausePanel(page)).toBeHidden();
  await expect(page.locator('#status')).toHaveText('Partida iniciada.');
});

test('Menu volta ao início com o recorde, e o espaço joga de novo', async ({ page }) => {
  await open(page);
  await expect(page.locator('#best')).toBeHidden();
  await page.keyboard.press('Space');
  await page.waitForTimeout(500);
  await page.keyboard.press('KeyP');
  await button(page, 'Menu').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  await expect(pausePanel(page)).toBeHidden();
  const best = await page.evaluate(() => localStorage.getItem('jump-geta:best'));
  await expect(page.locator('#best')).toHaveText(`Recorde ${best}`);
  await expect(button(page, 'Como jogar')).toBeVisible();

  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(page.locator('#best')).toBeHidden();
});

for (const name of ['Reiniciar', 'Menu']) {
  test(`o clique que traz a janela de volta não vale em ${name}`, async ({ page }) => {
    await openPaused(page);
    const phase = await button(page, name).evaluate((found) => {
      window.dispatchEvent(new Event('focus'));
      found.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      found.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      return document.getElementById('stage')?.dataset.phase;
    });
    expect(phase).toBe('paused');
    // O seguinte já é de propósito.
    await page.waitForTimeout(500);
    await button(page, name).click();
    await expect(pausePanel(page)).toBeHidden();
  });
}

test('na pausa, o som fica no painel, e o toque fora dos botões continua', async ({
  page,
  isMobile,
}) => {
  await openPaused(page);
  await expect(page.locator('#mute')).toBeHidden();
  await pausePanel(page).getByRole('button', { name: 'Som: ligado' }).click();
  await expect(button(page, 'Som: desligado')).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-phase', 'paused');

  // O título fica dentro do painel, mas não é botão.
  const title = await pausePanel(page).getByRole('heading').boundingBox();
  if (!title) throw new Error('O painel está sem título.');
  const [x, y] = [title.x + title.width / 2, title.y + title.height / 2];
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(stage(page)).toHaveAttribute('data-phase', 'resuming');
  await expect(page.locator('#mute')).toHaveText('Som: desligado');
});

test('o fim de jogo mostra o resultado, e Jogar de novo recomeça', async ({ page }) => {
  await open(page);
  await lose(page);
  await expect(overPanel(page)).toBeVisible();
  await expect(page.locator('#over-score')).toHaveText(/^\d+ pontos$/);
  await expect(page.locator('#over-best')).toHaveText('Novo recorde!');
  await expect(page.locator('#over-gems')).toHaveText(/^\d+ gemas?$/);
  await button(page, 'Jogar de novo').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(overPanel(page)).toBeHidden();
});

for (const [name, width, height] of [
  ['celular pequeno em pé', 320, 568],
  ['celular em pé', 390, 844],
  ['celular pequeno deitado', 568, 320],
  ['celular deitado', 740, 360],
  ['computador', 800, 600],
] as const) {
  test(`pausa e fim de jogo cabem na tela: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    /** Tudo dentro da tela, nenhum botão em cima do outro e nenhum texto fora do botão. */
    const check = async (panel: string, count: number): Promise<void> => {
      const problems = await page.locator(panel).evaluate(
        (found, [amount, screenWidth, screenHeight]) => {
          const buttons = [...found.querySelectorAll('button')];
          const boxes = [found, ...buttons].map((item) => item.getBoundingClientRect());
          const list: string[] = buttons.length === amount ? [] : [`${buttons.length} botões`];
          boxes.forEach((a, i) => {
            const isInside =
              a.left >= 0 && a.top >= 0 && a.right <= screenWidth && a.bottom <= screenHeight;
            if (a.width === 0 || !isInside) list.push(`fora da tela: ${i}`);
            if (i === 0) return;
            for (const b of boxes.slice(i + 1)) {
              const isApart =
                a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
              if (!isApart) list.push(`em cima de outro: ${i}`);
            }
          });
          for (const item of [found, ...buttons, ...found.querySelectorAll('h2, p')]) {
            if (item.scrollWidth > item.clientWidth) list.push(`texto largo: ${item.textContent}`);
          }
          return list;
        },
        [count, width, height] as const,
      );
      expect(problems, panel).toEqual([]);
    };

    await openPaused(page);
    await check('#pause', 4);
    await button(page, 'Reiniciar').click();
    await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver', { timeout: 15_000 });
    await expect(page.locator('#ranking-result')).toHaveText('Ranking: 1º');
    await expect(page.locator('#share')).toBeVisible();
    await check('#over', 3);
  });
}
