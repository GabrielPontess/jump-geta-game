import { expect, type Page } from '@playwright/test';
import { test } from './test';

test.use({ nick: 'Raposa' });

const stage = (page: Page) => page.locator('#stage');
const openButton = (page: Page) => page.locator('#guide-open');
const panel = (page: Page) => page.locator('#guide');
const content = (page: Page) => page.locator('#guide-content');
const closeButton = (page: Page) => page.locator('#guide-close');

async function open(page: Page): Promise<void> {
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
}

test('abre sem começar a partida, e depois de fechar o espaço joga', async ({ page }) => {
  await open(page);
  await openButton(page).click();
  await expect(panel(page)).toBeVisible();
  // Com o painel aberto, as teclas não chegam ao jogo.
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await closeButton(page).click();
  await expect(panel(page)).toBeHidden();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');

  await openButton(page).click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');

  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
});

test('o botão só aparece na tela de início', async ({ page }) => {
  await open(page);
  await expect(openButton(page)).toHaveText('Como jogar');
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(openButton(page)).toBeHidden();
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver', { timeout: 15_000 });
  await expect(page.locator('#ranking-result')).toBeVisible();
  await expect(openButton(page)).toBeHidden();
});

test('mostra o desenho de cada peça', async ({ page }) => {
  await open(page);
  await openButton(page).click();
  // Katana, duas gemas, seis obstáculos e seis inimigos.
  await expect(content(page).locator('canvas')).toHaveCount(15);
  const drawings = await content(page)
    .locator('canvas')
    .evaluateAll((all) =>
      (all as HTMLCanvasElement[]).map((canvas) => {
        const { width, height } = canvas;
        const data = canvas.getContext('2d')?.getImageData(0, 0, width, height).data ?? [];
        const isPainted = (x: number, y: number) => (data[(y * width + x) * 4 + 3] ?? 0) > 0;
        const rows = Array.from({ length: height }, (_, y) => y);
        const columns = Array.from({ length: width }, (_, x) => x);
        return {
          name: canvas.closest('li')?.querySelector('strong')?.textContent,
          // Sem sobra em volta, cada borda tem pelo menos um pixel pintado.
          isTrimmed:
            columns.some((x) => isPainted(x, 0)) &&
            columns.some((x) => isPainted(x, height - 1)) &&
            rows.some((y) => isPainted(0, y)) &&
            rows.some((y) => isPainted(width - 1, y)),
        };
      }),
    );
  expect(drawings.filter(({ isTrimmed }) => !isTrimmed)).toEqual([]);
});

test('os comandos são os do aparelho', async ({ page, isMobile }) => {
  await open(page);
  await openButton(page).click();
  await expect(content(page)).toContainText(isMobile ? 'Toque na tela' : 'seta para cima');
  await expect(content(page)).not.toContainText(isMobile ? 'Esc' : 'Deite o aparelho');
});

test('em inglês, o painel inteiro fica em inglês', async ({ page }) => {
  await open(page);
  await openButton(page).click();
  await closeButton(page).click();
  await page.getByRole('button', { name: 'English (United States)' }).click();
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(panel(page)).toContainText('Stay on the ground');
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  await expect(panel(page)).not.toContainText(/[ãáâçéêíóôõú]|pulo|pontos|Fechar/i);
});

test('o teclado rola o conteúdo, e ele volta ao começo ao reabrir', async ({ page, isMobile }) => {
  test.skip(isMobile, 'No celular, a rolagem é com o dedo.');
  await open(page);
  const scrolled = () => content(page).evaluate((found) => found.scrollTop);
  await openButton(page).click();
  await page.keyboard.press('End');
  await expect.poll(scrolled).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await openButton(page).click();
  expect(await scrolled()).toBe(0);
});

for (const [name, width, height] of [
  ['celular pequeno em pé', 320, 568],
  ['celular deitado', 740, 360],
  ['computador', 1280, 720],
] as const) {
  test(`cabe na tela: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const language of ['English (United States)', 'Português do Brasil']) {
      await page.getByRole('button', { name: language }).click();
      await openButton(page).click();
      await expect(panel(page)).toBeInViewport({ ratio: 1 });
      await expect(closeButton(page)).toBeInViewport({ ratio: 1 });
      // Só o conteúdo rola, e só para baixo.
      const spare = await panel(page).evaluate((dialog) => {
        const inner = dialog.querySelector('#guide-content');
        if (!inner) throw new Error('O painel está sem conteúdo.');
        return {
          panel: dialog.scrollHeight - dialog.clientHeight,
          panelSides: dialog.scrollWidth - dialog.clientWidth,
          contentSides: inner.scrollWidth - inner.clientWidth,
          isScrollable: inner.scrollHeight > inner.clientHeight,
          // Um desenho mais largo que o lugar dele cobriria o texto.
          tooWide: [...inner.querySelectorAll('canvas')].filter(
            (canvas) => canvas.offsetWidth > (canvas.parentElement?.clientWidth ?? 0),
          ).length,
        };
      });
      expect(spare).toEqual({
        panel: 0,
        panelSides: 0,
        contentSides: 0,
        isScrollable: true,
        tooWide: 0,
      });
      await closeButton(page).click();
    }
  });
}
