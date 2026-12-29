import { readdirSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { TEXTS } from '../src/texts';
import { test } from './test';

const stage = (page: Page) => page.locator('#stage');
const loading = (page: Page) => page.locator('#loading');
const text = (page: Page) => page.locator('#loading-text');
const tip = (page: Page) => page.locator('#loading-tip');
const button = (page: Page, name: string) => page.getByRole('button', { name });

const TRACK = '**/soundtrack-*.mp3';

async function press(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.locator('#game').tap();
  else await page.keyboard.press('Space');
}

/** Anota cada som pedido: gravações pela Web Audio e a trilha pelo elemento de áudio. */
async function recordSounds(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const sounds: string[] = [];
    Object.assign(window, { sounds });
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function (...args) {
      sounds.push('som');
      start.apply(this, args);
    };
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      sounds.push(this.src.startsWith('blob:') ? 'trilha pronta' : 'trilha da rede');
      return play.call(this);
    };
  });
  return () => page.evaluate(() => (window as unknown as { sounds: string[] }).sounds);
}

test('baixa tudo antes de liberar o jogo, e a partida já começa com som', async ({
  page,
  isMobile,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  const sounds = await recordSounds(page);
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await expect(loading(page)).toBeHidden();
  await expect(button(page, 'Som: ligado')).toBeVisible();
  // Conta os áudios do build, para o teste não mudar a cada fala nova.
  const sources = readdirSync('dist', { recursive: true, encoding: 'utf8' });
  const tracks = sources.filter((file) => file.endsWith('.mp3'));
  expect(tracks.length).toBeGreaterThan(0);
  expect(requests.filter((url) => url.endsWith('.mp3'))).toHaveLength(tracks.length);

  requests.length = 0;
  await press(page, isMobile);
  await expect.poll(sounds).toEqual(expect.arrayContaining(['som', 'trilha pronta']));
  expect(requests.filter((url) => /\.(mp3|png)$/.test(url))).toEqual([]);
});

test('a partida só começa depois que a saída de som abre', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    const phases: (string | undefined)[] = [];
    Object.assign(window, { phases });
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        phases.push(document.getElementById('stage')?.dataset.phase);
      }
    };
  });
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  const phases = await page.evaluate(() => (window as unknown as { phases: string[] }).phases);
  expect(phases).toEqual(['ready']);
});

test('com a trilha lenta, dá para jogar sem ela, e ela entra depois', async ({
  page,
  isMobile,
}) => {
  let release = (): void => undefined;
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(TRACK, async (route) => {
    await released;
    await route.continue();
  });
  await page.clock.install();
  const sounds = await recordSounds(page);
  await page.goto('./');
  await expect(text(page)).toHaveText('Carregando a trilha...', { timeout: 15_000 });
  await expect(button(page, 'Jogar sem esperar a música')).toBeHidden();
  await expect(stage(page)).not.toHaveAttribute('data-phase');

  await page.clock.fastForward(15_000);
  await button(page, 'Jogar sem esperar a música').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  expect(await sounds()).not.toContain('trilha pronta');
  release();
  await expect.poll(sounds).toContain('trilha pronta');
});

test('enquanto carrega, mostra dicas que se revezam', async ({ page }) => {
  await page.route(TRACK, () => undefined);
  await page.clock.install();
  await page.goto('./');
  await expect(text(page)).toHaveText('Carregando a trilha...', { timeout: 15_000 });
  await expect(tip(page)).toHaveText(/^Dica: ./);
  const first = await tip(page).textContent();
  await page.clock.fastForward(6000);
  await expect(tip(page)).toHaveText(/^Dica: ./);
  await expect(tip(page)).not.toHaveText(first ?? '');

  // O botão usa o lugar da dica.
  await page.clock.fastForward(10_000);
  await expect(button(page, 'Jogar sem esperar a música')).toBeVisible();
  await expect(tip(page)).toBeHidden();
});

for (const [name, width, height] of [
  ['celular pequeno em pé', 320, 568],
  ['celular pequeno deitado', 568, 320],
  ['computador', 1280, 720],
] as const) {
  test(`a arte cobre a tela, e tudo cabe embaixo: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route(TRACK, () => undefined);
    const art = page.waitForResponse('**/loading.webp');
    await page.goto('./');
    expect((await art).ok()).toBe(true);
    await expect(tip(page)).toHaveText(/^Dica: ./, { timeout: 15_000 });
    expect(await loading(page).boundingBox()).toEqual({ x: 0, y: 0, width, height });

    // A dica mais longa, para o teste não depender do sorteio.
    const longest = TEXTS.pt.loading.tips(false).reduce((a, b) => (b.length > a.length ? b : a));
    await tip(page).evaluate((element, value) => {
      element.textContent = value;
    }, `Dica: ${longest}`);
    // O rosto de Ceci termina a um terço da altura e, com a tela deitada, antes do meio dela.
    const title = await loading(page).getByRole('heading', { name: 'Jump Geta!' }).boundingBox();
    if (!title) throw new Error('A logo não está na tela.');
    expect(title.y > height / 3 || title.x > width / 2).toBe(true);
    expect(title.x >= 0 && title.x + title.width <= width).toBe(true);
    const bar = await loading(page).getByRole('progressbar').boundingBox();
    expect(bar && title.y + title.height).toBeLessThanOrEqual(bar?.y ?? 0);
    const box = await tip(page).boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
    expect(box && box.y + box.height).toBeLessThanOrEqual(height);
  });
}

test('sem um sprite não há jogo, e tentar de novo resolve', async ({ page }) => {
  let online = false;
  let attempts = 0;
  await page.route('**/eagle.png', async (route) => {
    attempts++;
    if (online) await route.continue();
    else await route.abort();
  });
  await page.goto('./');
  await expect(text(page)).toHaveText('Não foi possível carregar os sprites.', { timeout: 15_000 });
  expect(attempts).toBe(3);
  await expect(button(page, 'Jogar assim mesmo')).toBeHidden();
  online = true;
  await button(page, 'Tentar de novo').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  expect(attempts).toBe(4);
});

test('sem um som, dá para jogar assim mesmo', async ({ page, isMobile }) => {
  await page.route('**/died-1-*.mp3', (route) => route.fulfill({ status: 404 }));
  await page.goto('./');
  await expect(text(page)).toHaveText('Alguns sons não carregaram.', { timeout: 15_000 });
  await expect(button(page, 'Tentar de novo')).toBeVisible();
  await button(page, 'Jogar assim mesmo').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
});

test('em inglês, os avisos de carregamento também mudam', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('jump-geta:language', 'en');
  });
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('./');
  await expect(text(page)).toHaveText('Could not open the game.');
  await page.unroute('**/assets/index-*.js');
  await page.route('**/died-1-*.mp3', (route) => route.fulfill({ status: 404 }));
  await button(page, 'Try again').click();
  await expect(text(page)).toHaveText('Some sounds did not load.', { timeout: 15_000 });
  await expect(page.locator('#game')).toHaveAttribute('aria-label', /^Jump Geta: jump over/);
  await button(page, 'Play anyway').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
});

test('se o script do jogo não baixar, a tela avisa e recarrega', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('./');
  await expect(text(page)).toHaveText('Não foi possível abrir o jogo.');
  await page.unroute('**/assets/index-*.js');
  await button(page, 'Tentar de novo').click();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
});
