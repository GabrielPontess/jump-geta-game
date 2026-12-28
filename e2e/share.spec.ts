import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { test } from './test';

test.use({ nick: 'Raposa' });

const stage = (page: Page) => page.locator('#stage');
const shareButton = (page: Page) => page.getByRole('button', { name: 'Compartilhar' });

/** Sem pular, a katana corta o primeiro obstáculo e o segundo encerra a partida. */
async function playUntilDefeat(page: Page): Promise<void> {
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver', { timeout: 15_000 });
}

async function loseGame(page: Page): Promise<void> {
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  await expect(shareButton(page)).toBeHidden();
  await playUntilDefeat(page);
  await expect(shareButton(page)).toBeVisible();
}

/** Troca o menu de compartilhar do aparelho. `error` é o erro devolvido por ele. */
async function fakeShareMenu(page: Page, error?: string): Promise<void> {
  await page.addInitScript((name) => {
    const shares: unknown[] = [];
    Object.assign(window, { shares });
    navigator.canShare = () => true;
    navigator.share = (data) => {
      const [file] = data?.files ?? [];
      shares.push({ text: data?.text, url: data?.url, type: file?.type, size: file?.size });
      return name ? Promise.reject(new DOMException('', name)) : Promise.resolve();
    };
  }, error);
}

const shares = (page: Page) =>
  page.evaluate(() => (window as unknown as { shares: Record<string, unknown>[] }).shares);

test('sem menu de compartilhar, baixa a imagem do resultado', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(navigator, { canShare: undefined });
  });
  await loseGame(page);

  const downloading = page.waitForEvent('download');
  await shareButton(page).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('jump-geta.png');

  const png = await readFile(await download.path());
  expect(png.toString('latin1', 1, 4)).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1600, 1200]);

  await expect(page.getByRole('button', { name: 'Imagem salva' })).toBeVisible();
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver');
});

test('no celular, abre o menu com a imagem, a frase e o link', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'No computador a imagem é baixada.');
  await fakeShareMenu(page);
  await loseGame(page);
  await shareButton(page).tap();

  await expect.poll(() => shares(page)).toHaveLength(1);
  const [share] = await shares(page);
  expect(share?.text).toMatch(/^Fiz \d+ pontos no Jump Geta\. Consegue passar\?$/);
  expect(share?.url).toBe('https://gabrielpontess.github.io/jump-geta-game/');
  expect(share?.type).toBe('image/png');
  expect(share?.size).toBeGreaterThan(0);
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver');
});

test('cancelar o menu não baixa nada', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'No computador a imagem é baixada.');
  let downloads = 0;
  page.on('download', () => downloads++);
  await fakeShareMenu(page, 'AbortError');
  await loseGame(page);
  await shareButton(page).tap();

  await expect.poll(() => shares(page)).toHaveLength(1);
  await expect(shareButton(page)).toBeVisible();
  expect(downloads).toBe(0);
});

test('se o menu falhar, baixa a imagem', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'No computador a imagem é baixada.');
  await fakeShareMenu(page, 'NotAllowedError');
  await loseGame(page);
  const downloading = page.waitForEvent('download');
  await shareButton(page).tap();
  expect((await downloading).suggestedFilename()).toBe('jump-geta.png');
});

test('depois do clique, o espaço reinicia e o botão some', async ({ page }) => {
  await loseGame(page);
  await shareButton(page).click();
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(page.locator('#share')).toBeHidden();
  // Na derrota seguinte o botão volta com o texto original.
  await expect(shareButton(page)).toBeVisible({ timeout: 15_000 });
});

test('gera a imagem fora da thread do jogo, para a derrota não travar', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { encodedInPage: 0 });
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const { toDataURL } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      (window as unknown as { encodedInPage: number }).encodedInPage++;
      return toDataURL.apply(this, args);
    };
  });
  await loseGame(page);
  const encodedInPage = await page.evaluate(
    () => (window as unknown as { encodedInPage: number }).encodedInPage,
  );
  expect(encodedInPage).toBe(0);
});

test('sem Worker, a imagem sai do mesmo jeito', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { Worker: undefined });
    Object.assign(navigator, { canShare: undefined });
  });
  await loseGame(page);
  const downloading = page.waitForEvent('download');
  await shareButton(page).click();
  const png = await readFile(await (await downloading).path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1600, 1200]);
});

test('o botão espera a imagem da derrota atual, não a da anterior', async ({ page }) => {
  // Segura cada pedido de imagem até o teste liberar.
  await page.addInitScript(() => {
    const held: (() => void)[] = [];
    Object.assign(window, { held });
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const { postMessage } = Worker.prototype;
    Worker.prototype.postMessage = function (...args: unknown[]) {
      held.push(() => {
        Reflect.apply(postMessage, this, args);
      });
    };
  });
  const held = () =>
    page.evaluate(() => (window as unknown as { held: (() => void)[] }).held.length);
  const release = (index: number) =>
    page.evaluate((i) => {
      (window as unknown as { held: (() => void)[] }).held[i]?.();
    }, index);

  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  await playUntilDefeat(page);
  await expect.poll(held).toBe(1);
  // O reinício só vale meio segundo depois da derrota.
  await page.waitForTimeout(1000);
  await expect(page.locator('#share')).toBeHidden();

  await playUntilDefeat(page);
  await expect.poll(held).toBe(2);
  await release(0);
  await page.waitForTimeout(1000);
  await expect(page.locator('#share')).toBeHidden();

  await release(1);
  await expect(shareButton(page)).toBeVisible();
});
