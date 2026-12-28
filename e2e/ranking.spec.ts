import { expect, type Page } from '@playwright/test';
import { test } from './test';

const stage = (page: Page) => page.locator('#stage');
const openButton = (page: Page) => page.locator('#ranking-open');
const panel = (page: Page) => page.getByRole('dialog', { name: 'Ranking' });
const nickField = (page: Page) => page.getByLabel(/Escolha um nick|Pick a nickname/);
const rows = (page: Page) => panel(page).getByRole('listitem');

async function open(page: Page): Promise<void> {
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
}

/** Sem pular, a katana corta o primeiro obstáculo e o segundo encerra a partida. */
async function loseGame(page: Page): Promise<void> {
  await expect(openButton(page)).toBeVisible();
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  await expect(openButton(page)).toBeHidden();
  await expect(stage(page)).toHaveAttribute('data-phase', 'gameOver', { timeout: 15_000 });
  await expect(openButton(page)).toBeVisible();
}

async function useSavedNick(page: Page, nick: string): Promise<void> {
  await page.addInitScript((saved) => {
    localStorage.setItem('jump-geta:nick', saved);
  }, nick);
}

test('depois da derrota, a pessoa escolhe um nick e entra no ranking', async ({
  page,
  ranking,
}) => {
  ranking.others = [{ nick: 'Lua7', score: 9000 }];
  await open(page);
  await loseGame(page);
  await expect(openButton(page)).toHaveText('Ranking');
  await openButton(page).click();
  await expect(rows(page)).toHaveText([/1.*Lua7.*9000/]);

  await nickField(page).fill('Raposa');
  await nickField(page).press('Enter');
  await expect(panel(page)).toContainText('Você está em 2º');
  await expect(nickField(page)).toBeHidden();
  await expect(rows(page)).toHaveText([/1.*Lua7.*9000/, /2.*Raposa.*\d+/]);
  await expect(panel(page).locator('[aria-current]')).toContainText('Raposa');
  await panel(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(openButton(page)).toHaveText('Ranking: 2º');
});

test('com nick, a partida seguinte vai sozinha, e o botão mostra a posição', async ({
  page,
  ranking,
}) => {
  ranking.me = { nick: 'Raposa', score: 0 };
  await useSavedNick(page, 'Raposa');
  await open(page);
  await loseGame(page);
  await expect(openButton(page)).toHaveText('Ranking: 1º');
  expect(ranking.me.score).toBeGreaterThan(0);
});

test('digitar o nick não mexe no jogo', async ({ page }) => {
  await open(page);
  await openButton(page).click();
  await nickField(page).pressSequentially('mapa p');
  await expect(nickField(page)).toHaveValue('mapa p');
  await expect(page.locator('#mute')).toHaveText('Som: ligado');
  // Clicar em um texto do painel tira o foco do campo.
  await panel(page).getByRole('heading').click();
  await page.keyboard.press('Space');
  await page.keyboard.press('KeyM');
  await expect(page.locator('#mute')).toHaveText('Som: ligado');
  await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
});

test('fechar o painel não começa partida, e depois o espaço joga', async ({ page }) => {
  await open(page);
  for (const close of [
    () => page.keyboard.press('Escape'),
    () => panel(page).getByRole('button', { name: 'Fechar' }).click(),
  ]) {
    await openButton(page).click();
    await expect(panel(page)).toBeVisible();
    await close();
    await expect(panel(page)).toBeHidden();
    await expect(stage(page)).toHaveAttribute('data-phase', 'ready');
  }
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
});

test('nick com dono avisa e mantém o que foi digitado', async ({ page, ranking }) => {
  ranking.others = [{ nick: 'Lua7', score: 10 }];
  await open(page);
  await openButton(page).click();
  await nickField(page).fill('Lua7');
  await page.getByRole('button', { name: 'Entrar no ranking' }).click();
  await expect(panel(page)).toContainText('Esse nick já tem dono.');
  await expect(nickField(page)).toHaveValue('Lua7');
  await nickField(page).fill('Raposa');
  await expect(panel(page)).not.toContainText('Esse nick já tem dono.');
  await page.getByRole('button', { name: 'Entrar no ranking' }).click();
  await expect(nickField(page)).toBeHidden();
});

test('dá para trocar de nick', async ({ page, ranking }) => {
  ranking.me = { nick: 'Raposa', score: 500 };
  await useSavedNick(page, 'Raposa');
  await open(page);
  await openButton(page).click();
  await expect(panel(page)).toContainText('Você está em 1º');
  await page.getByRole('button', { name: 'Trocar nick' }).click();
  await expect(nickField(page)).toHaveValue('Raposa');
  await nickField(page).fill('Katana');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(rows(page)).toHaveText([/1.*Katana.*500/]);
});

test('com a API fora do ar, o jogo segue e o painel avisa', async ({ page, ranking }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  ranking.isDown = true;
  await useSavedNick(page, 'Raposa');
  await open(page);
  await loseGame(page);
  await openButton(page).click();
  await expect(panel(page)).toContainText('Sem conexão com o ranking. A partida não pontuou.');

  await page.keyboard.press('Escape');
  await page.keyboard.press('Space');
  await expect(stage(page)).toHaveAttribute('data-phase', 'playing');
  expect(errors).toEqual([]);
});

test('quando a conexão volta, dá para entrar no ranking sem fechar o painel', async ({
  page,
  ranking,
}) => {
  ranking.isDown = true;
  await open(page);
  await openButton(page).click();
  await expect(panel(page)).toContainText('Sem conexão com o ranking.');
  await expect(panel(page)).not.toContainText('A partida não pontuou.');
  ranking.isDown = false;
  await nickField(page).fill('Raposa');
  await nickField(page).press('Enter');
  await expect(nickField(page)).toBeHidden();
  await expect(panel(page)).toContainText('Ninguém pontuou ainda.');
  await expect(panel(page)).not.toContainText('Sem conexão');
});

test('partida longa demais explica por que não pontuou', async ({ page, ranking }) => {
  ranking.me = { nick: 'Raposa', score: 500 };
  ranking.refusal = 'match-expired';
  await useSavedNick(page, 'Raposa');
  await open(page);
  await loseGame(page);
  await openButton(page).click();
  await expect(panel(page)).toContainText('A partida passou de 30 min e não pontuou.');
  await expect(rows(page)).toHaveText([/1.*Raposa.*500/]);
});

test('quem está fora dos 100 aparece no fim da lista', async ({ page, ranking }) => {
  ranking.others = Array.from({ length: 120 }, (_, i) => ({ nick: `n${i}`, score: 2000 - i }));
  ranking.me = { nick: 'Raposa', score: 10 };
  await useSavedNick(page, 'Raposa');
  await open(page);
  await openButton(page).click();
  await expect(rows(page)).toHaveCount(101);
  await expect(rows(page).last()).toHaveText(/121.*Raposa.*10/);
});

test('em inglês, o painel inteiro fica em inglês', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'English (United States)' }).click();
  await openButton(page).click();
  await expect(panel(page)).toContainText('No scores yet.');
  await nickField(page).fill('Fox');
  await page.getByRole('button', { name: 'Join the ranking' }).click();
  await expect(page.getByRole('button', { name: 'Change nickname' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  await expect(panel(page)).not.toContainText(/nick já|Fechar|Escolha|Ninguém/);
});

for (const [name, width, height] of [
  ['celular pequeno em pé', 320, 568],
  ['celular deitado', 740, 360],
  ['computador', 1280, 720],
] as const) {
  test(`cabe na tela: ${name}`, async ({ page, ranking }) => {
    ranking.others = Array.from({ length: 120 }, (_, i) => ({
      nick: `Jogador${String(i).padStart(5, '0')}`,
      score: 9999,
    }));
    ranking.me = { nick: 'WWWWWWWWWWWW', score: 0 };
    await useSavedNick(page, 'WWWWWWWWWWWW');
    await page.setViewportSize({ width, height });
    await open(page);
    const box = async (selector: string) => {
      const found = await page.locator(selector).boundingBox();
      if (!found) throw new Error(`${selector} não está na tela.`);
      expect(found.x).toBeGreaterThanOrEqual(0);
      expect(found.x + found.width).toBeLessThanOrEqual(width);
      expect(found.y).toBeGreaterThanOrEqual(0);
      expect(found.y + found.height).toBeLessThanOrEqual(height);
      return found;
    };
    const languages = await box('#languages');
    expect((await box('#ranking-open')).x).toBeGreaterThanOrEqual(languages.x + languages.width);

    await loseGame(page);
    await expect(openButton(page)).toHaveText('Ranking: 121º');
    await expect(page.locator('#share')).toBeVisible();
    const share = await box('#share');
    expect((await box('#ranking-open')).x).toBeGreaterThanOrEqual(share.x + share.width);

    await openButton(page).click();
    await expect(rows(page)).toHaveCount(101);
    await box('#ranking');
    await box('#ranking-close');
    // A lista rola dentro do painel, sem passar dos lados.
    const overflow = await panel(page).evaluate(
      (dialog) => dialog.scrollWidth - dialog.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    // Com o campo do nick aberto, só a lista rola.
    await page.getByRole('button', { name: 'Trocar nick' }).click();
    await expect(nickField(page)).toBeVisible();
    const hidden = await panel(page).evaluate(
      (dialog) => dialog.scrollHeight - dialog.clientHeight,
    );
    expect(hidden).toBeLessThanOrEqual(0);
  });
}
