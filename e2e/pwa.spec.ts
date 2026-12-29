import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect, type BrowserContext, type Page } from '@playwright/test';
import { preview } from 'vite';
import { test as base } from './test';

interface Site {
  readonly url: string;
  /** Endereços pedidos ao servidor. O que o navegador tira do cache não entra. */
  readonly requests: string[];
  /** Publica outra versão, marcada para o teste reconhecer. */
  publish: () => Promise<void>;
  close: () => Promise<void>;
}

/** Uma cópia do build em servidor próprio, para o teste publicar versões e derrubar a rede. */
const test = base.extend<{ site: Site }>({
  // eslint-disable-next-line no-empty-pattern
  site: async ({}, use) => {
    const outDir = await mkdtemp(join(tmpdir(), 'jump-geta-'));
    await cp('dist', outDir, { recursive: true });
    const server = await preview({
      logLevel: 'error',
      build: { outDir },
      // O mesmo cache do GitHub Pages.
      preview: { port: 4180, headers: { 'Cache-Control': 'max-age=600' } },
    });
    const requests: string[] = [];
    server.httpServer.on('request', ({ url = '' }: { url?: string }) => requests.push(url));
    let isOpen = true;
    const close = async (): Promise<void> => {
      if (isOpen) await server.close();
      isOpen = false;
    };
    const edit = async (file: string, change: (text: string) => string): Promise<void> => {
      const path = join(outDir, file);
      const before = await readFile(path, 'utf8');
      const after = change(before);
      expect(after, `${file} precisa mudar`).not.toBe(before);
      await writeFile(path, after);
    };
    await use({
      url: server.resolvedUrls?.local[0] ?? '',
      requests,
      publish: async () => {
        await edit('index.html', (html) =>
          html.replace('</head>', '<meta name="edicao" content="nova" /></head>'),
        );
        await edit('sw.js', (script) => script.replace(revisionOf('index.html'), '$1nova$3'));
      },
      close,
    });
    await close();
    await rm(outDir, { recursive: true, force: true });
  },
});

test.use({ nick: 'Raposa', serviceWorkers: 'allow' });

/** Trecho do `sw.js` com a versão do arquivo. Um nome que já muda sozinho traz `null`. */
function revisionOf(file: string): RegExp {
  const name = file.replaceAll('.', '\\.');
  return new RegExp(`(url:"${name}",revision:"|revision:")([0-9a-f]+)("(?:,url:"${name}")?)`);
}

const stage = (page: Page) => page.locator('#stage');
const updateButton = (page: Page) => page.locator('#update');
const installButton = (page: Page) => page.locator('#install-open');

async function press(page: Page, isMobile: boolean): Promise<void> {
  // No canto, longe dos botões do fim de jogo.
  if (isMobile) await page.locator('#game').tap({ position: { x: 20, y: 150 } });
  else await page.keyboard.press('Space');
}

/** Abre o jogo. Nada sai do computador, nem pelo service worker. */
async function open(page: Page, url: string): Promise<void> {
  await page.context().route(
    ({ hostname }) => hostname !== 'localhost',
    (route) => route.abort(),
  );
  await page.goto(url);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
}

/** Espera o jogo inteiro ficar guardado no aparelho. */
async function waitUntilStored(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
}

/** O botão aparece sozinho sobre a tela, então não pode encobrir outro em nenhum formato. */
async function expectUpdateApart(page: Page): Promise<void> {
  const original = page.viewportSize();
  for (const [width, height] of [
    [1280, 720],
    [800, 600],
    [900, 900],
    [740, 360],
    [568, 320],
    [390, 844],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    const problems = await page.evaluate(() => {
      const update = document.querySelector('#update')?.getBoundingClientRect();
      if (!update?.width) return ['o botão não está na tela'];
      const { left, top, right, bottom } = update;
      const covered = [...document.querySelectorAll('button, a')].filter((other) => {
        const box = other.getBoundingClientRect();
        const isApart =
          box.right <= left || right <= box.left || box.bottom <= top || bottom <= box.top;
        return other.id !== 'update' && box.width > 0 && !isApart;
      });
      const isInside = left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight;
      return [...covered.map(({ id }) => id), ...(isInside ? [] : ['fora da tela'])];
    });
    expect(problems, `${width}x${height}`).toEqual([]);
  }
  if (original) {
    await page.setViewportSize(original);
    // Girar a tela pausa a partida, e o aviso só chega no quadro seguinte.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  }
}

/** O que o Chrome avisa quando a página pode ser instalada. */
async function offerInstall(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const counter = { prompts: 0 };
    Object.assign(window, { counter });
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => {
        counter.prompts++;
        return Promise.resolve({ outcome: 'dismissed' });
      },
    });
    window.dispatchEvent(event);
  });
  return () =>
    page.evaluate(() => (window as unknown as { counter: { prompts: number } }).counter.prompts);
}

test('depois da primeira visita, abre e joga sem internet', async ({ page, site, isMobile }) => {
  await open(page, site.url);
  await waitUntilStored(page);
  await site.close();

  // Sem um som ou a trilha, o jogo pararia no aviso do carregamento.
  await page.reload();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
});

test('sem internet, quem abre com o som desligado ouve a trilha ao religar', async ({
  page,
  site,
}) => {
  await open(page, site.url);
  await waitUntilStored(page);
  await site.close();
  await page.addInitScript(() => {
    localStorage.setItem('jump-geta:muted', 'true');
    const played: string[] = [];
    Object.assign(window, { played });
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      played.push(this.src);
      return play.call(this);
    };
  });
  await page.reload();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyM');
  // Da memória. Pelo endereço, o Safari não toca o que vem do service worker.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { played: string[] }).played))
    .toEqual([expect.stringMatching(/^blob:/)]);
});

test('a primeira visita baixa a trilha uma vez só', async ({ browser, site }) => {
  // Em um contexto à parte: controlar a rede, como nos outros testes, desliga o cache.
  const context: BrowserContext = await browser.newContext({ serviceWorkers: 'allow' });
  const page = await context.newPage();
  await page.goto(site.url);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await waitUntilStored(page);
  expect(site.requests.filter((url) => url.includes('soundtrack'))).toHaveLength(1);
  await context.close();
});

test('uma imagem trocada com o mesmo nome chega a quem já jogou', async () => {
  const script = await readFile('dist/sw.js', 'utf8');
  for (const file of ['index.html', 'assets/images/sky.png']) {
    expect(script).toMatch(revisionOf(file));
  }
});

test('a versão nova espera a pessoa, e nunca entra no meio da partida', async ({
  page,
  site,
  ranking,
  isMobile,
}) => {
  await open(page, site.url);
  await waitUntilStored(page);
  await page.reload();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await expect(updateButton(page)).toBeHidden();

  await site.publish();
  // A pessoa volta para o jogo.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(updateButton(page)).toHaveText('Atualizar');
  await expect(page.locator('#status')).toHaveText('Versão nova disponível.');
  await offerInstall(page);
  await expect(installButton(page)).toBeVisible();
  await expectUpdateApart(page);

  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(updateButton(page)).toBeHidden();
  ranking.isDown = true;
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver', { timeout: 20_000 });

  // A partida espera o ranking voltar, e recarregar a perderia.
  const rankingButton = page.locator('#ranking-result');
  await expect(rankingButton).toContainText(/vai\sreenviar/, { timeout: 15_000 });
  await expect(updateButton(page)).toBeHidden();
  ranking.isDown = false;
  await rankingButton.click();
  await expect(rankingButton).toHaveText('Ranking: 1º');
  await page.locator('#ranking-close').click();
  await expect(updateButton(page)).toBeVisible();
  await expectUpdateApart(page);

  await expect(page.locator('meta[name=edicao]')).toHaveCount(0);
  await updateButton(page).click();
  await expect(page.locator('meta[name=edicao]')).toHaveCount(1);
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await expect(updateButton(page)).toBeHidden();
});

test('com duas abas, atualizar uma não derruba a partida da outra', async ({
  page,
  site,
  isMobile,
}) => {
  await open(page, site.url);
  await waitUntilStored(page);
  await page.reload();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  const other = await page.context().newPage();
  await other.goto(site.url);
  await expect(stage(other)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });

  await page.bringToFront();
  await site.publish();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(updateButton(page)).toBeVisible();
  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(stage(page)).toHaveAttribute('data-phase', 'paused');

  await other.bringToFront();
  await updateButton(other).click();
  await expect(other.locator('meta[name=edicao]')).toHaveCount(1);
  await page.bringToFront();
  await expect(page.locator('meta[name=edicao]')).toHaveCount(0);
  await expect(stage(page)).toHaveAttribute('data-phase', 'paused');
});

test('o navegador aceita instalar o jogo', async ({ page, site }) => {
  await open(page, site.url);
  const devtools = await page.context().newCDPSession(page);
  const { installabilityErrors } = await devtools.send('Page.getInstallabilityErrors');
  // O navegador dos testes roda como janela anônima, que não instala nada.
  const problems = installabilityErrors.filter(({ errorId }) => errorId !== 'in-incognito');
  expect(problems).toEqual([]);
});

test('o convite instala sem começar a partida, e some depois', async ({ page, site, isMobile }) => {
  await open(page, site.url);
  await expect(installButton(page)).toBeHidden();
  const prompts = await offerInstall(page);
  await expect(installButton(page)).toHaveAccessibleName('Instalar');
  await installButton(page).click();
  expect(await prompts()).toBe(1);
  await expect(installButton(page)).toBeHidden();
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');

  await offerInstall(page);
  await expect(installButton(page)).toBeVisible();
  await press(page, isMobile);
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(installButton(page)).toBeHidden();
});

test.describe('no iPhone', () => {
  test.skip(({ isMobile }) => !isMobile, 'Só vale no celular.');

  /** Só o iPhone e o iPad têm `navigator.standalone`. */
  const beIphone = (page: Page, isInstalled: boolean) =>
    page.addInitScript((standalone) => {
      Object.defineProperty(navigator, 'standalone', { value: standalone });
    }, isInstalled);

  test('o convite ensina a instalar e avisa que o nick não vai junto', async ({ page, site }) => {
    await beIphone(page, false);
    await open(page, site.url);
    await installButton(page).tap();
    const guide = page.locator('#install');
    await expect(guide).toBeVisible();
    await expect(guide).toContainText('Adicionar à Tela de Início');
    await expect(guide).toContainText('nick');
    await page.locator('#install-close').tap();
    await expect(guide).toBeHidden();
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  });

  test('no app instalado, não há convite', async ({ page, site }) => {
    await beIphone(page, true);
    await open(page, site.url);
    await expect(installButton(page)).toBeHidden();
  });
});

test('no app instalado, não há convite nem botão de tela cheia', async ({
  site,
  viewport,
  hasTouch,
}) => {
  // Uma janela de app de verdade: o navegador ignora o pedido para simular uma.
  const app = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--app=${site.url}`],
    serviceWorkers: 'block',
    viewport,
    hasTouch,
    // Com ele, a janela abre em branco. Sem a linha, valeria o do projeto. Para o jogo, conta o toque.
    isMobile: false,
  });
  const page = app.pages()[0] ?? (await app.waitForEvent('page'));
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready', { timeout: 15_000 });
  await offerInstall(page);
  await expect(page.locator('#guide-open')).toBeVisible();
  await expect(installButton(page)).toBeHidden();
  await expect(page.locator('#fullscreen')).toBeHidden();
  await app.close();
});
