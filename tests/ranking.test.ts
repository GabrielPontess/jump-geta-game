import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ranking } from '../src/engine/ranking';

const API = 'https://api.test';

type Answer = [status: number, body: unknown] | 'offline';

/** API de mentira. Cada pedido recebe a resposta combinada e fica anotado. */
function fakeApi(answers: Record<string, Answer | (() => Answer | Promise<Answer>)> = {}) {
  const calls: { request: string; body: unknown; key: string | null }[] = [];
  let matches = 0;
  const all: typeof answers = {
    'POST /matches': () => [201, { matchId: `m${++matches}` }],
    'POST /scores': [200, { position: 1, best: 500 }],
    'PUT /player': [200, { nick: 'Raposa' }],
    'GET /ranking': [200, { players: [], me: null }],
    ...answers,
  };
  const request: typeof fetch = async (input, init) => {
    const name = `${init?.method ?? 'GET'} ${(input as string).replace(API, '')}`;
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    calls.push({ request: name, body, key: new Headers(init?.headers).get('Authorization') });
    const answer = all[name];
    const reply = typeof answer === 'function' ? await answer() : answer;
    if (!reply || reply === 'offline') throw new TypeError('sem rede');
    return Response.json(reply[1], { status: reply[0] });
  };
  const sent = (name: string) => calls.filter((call) => call.request === name);
  return { request, calls, sent };
}

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const items = new Map<string, string>();
  return {
    getItem: (name) => items.get(name) ?? null,
    setItem: (name, value) => void items.set(name, value),
    removeItem: (name) => void items.delete(name),
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function withNick(api: ReturnType<typeof fakeApi>): Promise<Ranking> {
  const ranking = new Ranking(API, api.request);
  await ranking.saveNick('Raposa');
  return ranking;
}

describe('partida', () => {
  it('avisa o início e envia os pontos com o código da partida', async () => {
    const api = fakeApi();
    const ranking = await withNick(api);
    ranking.startMatch();
    expect(await ranking.finishMatch(500)).toEqual({ position: 1, best: 500 });
    expect(api.sent('POST /scores')).toMatchObject([{ body: { matchId: 'm1', score: 500 } }]);
  });

  it('a derrota espera a resposta do início, em internet lenta', async () => {
    let answer: (reply: Answer) => void = () => undefined;
    const slow = new Promise<Answer>((resolve) => {
      answer = resolve;
    });
    const api = fakeApi({ 'POST /matches': () => slow });
    const ranking = await withNick(api);
    ranking.startMatch();
    const result = ranking.finishMatch(500);
    expect(api.sent('POST /scores')).toHaveLength(0);
    answer([201, { matchId: 'lenta' }]);
    expect(await result).toEqual({ position: 1, best: 500 });
    expect(api.sent('POST /scores')).toMatchObject([{ body: { matchId: 'lenta' } }]);
  });

  it('se o início falhar, avisa, e a partida seguinte volta a pontuar', async () => {
    let isDown = true;
    const api = fakeApi({
      'POST /matches': () => (isDown ? 'offline' : [201, { matchId: 'm2' }]),
    });
    const ranking = await withNick(api);
    ranking.startMatch();
    expect(await ranking.finishMatch(500)).toBe('offline');
    expect(api.sent('POST /scores')).toHaveLength(0);
    isDown = false;
    ranking.startMatch();
    expect(await ranking.finishMatch(600)).toEqual({ position: 1, best: 500 });
  });

  it('uma partida nova não troca o código da que acabou', async () => {
    const api = fakeApi();
    const ranking = await withNick(api);
    ranking.startMatch();
    const first = ranking.finishMatch(500);
    ranking.startMatch();
    await first;
    expect(api.sent('POST /scores')).toMatchObject([{ body: { matchId: 'm1' } }]);
  });

  it.each([
    ['score-too-high', 422, 'rejected'],
    ['match-used', 409, 'rejected'],
    ['match-expired', 410, 'match-expired'],
    // A API apaga a partida depois de 1 h, então o código sumir também é demora.
    ['match-not-found', 404, 'match-expired'],
    ['too-many-requests', 429, 'offline'],
  ])('a recusa %s vira aviso', async (error, status, problem) => {
    const ranking = await withNick(fakeApi({ 'POST /scores': [status, { error }] }));
    ranking.startMatch();
    expect(await ranking.finishMatch(500)).toBe(problem);
  });

  it('resposta que não é da API conta como fora do ar', async () => {
    const page = () => Promise.resolve(new Response('<h1>502</h1>', { status: 502 }));
    const ranking = new Ranking(API, page);
    ranking.startMatch();
    expect(await ranking.finishMatch(500)).toBe('offline');
    expect(await ranking.list()).toBe('offline');
    expect(await ranking.saveNick('Raposa')).toBe('offline');
  });
});

describe('nick', () => {
  it('sem nick, guarda o melhor resultado e envia quando a pessoa escolhe um', async () => {
    const api = fakeApi();
    const ranking = new Ranking(API, api.request);
    for (const score of [300, 700, 200]) {
      ranking.startMatch();
      expect(await ranking.finishMatch(score)).toBeNull();
    }
    expect(api.sent('POST /scores')).toHaveLength(0);
    expect(await ranking.saveNick('Raposa')).toEqual({ position: 1, best: 500 });
    expect(api.sent('POST /scores')).toMatchObject([{ body: { matchId: 'm2', score: 700 } }]);
    // Já foi enviado. Trocar de nick não repete.
    expect(await ranking.saveNick('Lua7')).toBeNull();
    expect(api.sent('POST /scores')).toHaveLength(1);
  });

  it('fica salvo no aparelho, como a API devolveu', async () => {
    const api = fakeApi({ 'PUT /player': [200, { nick: 'José' }] });
    const ranking = new Ranking(API, api.request);
    expect(ranking.nick).toBeNull();
    await ranking.saveNick('  José ');
    expect(api.sent('PUT /player')).toMatchObject([{ body: { nick: 'José' } }]);
    expect(ranking.nick).toBe('José');
    expect(new Ranking(API, api.request).nick).toBe('José');
  });

  it.each([
    ['nick-invalid', 422],
    ['nick-blocked', 422],
    ['nick-taken', 409],
  ])('com %s, mantém o nick anterior e o resultado guardado', async (error, status) => {
    let refusal: Answer | null = [status, { error }];
    const api = fakeApi({ 'PUT /player': () => refusal ?? [200, { nick: 'Lua7' }] });
    const ranking = new Ranking(API, api.request);
    ranking.startMatch();
    await ranking.finishMatch(500);
    expect(await ranking.saveNick('Raposa')).toBe(error);
    expect(ranking.nick).toBeNull();
    refusal = null;
    expect(await ranking.saveNick('Lua7')).toEqual({ position: 1, best: 500 });
  });

  it('se a API não conhece mais a pessoa, pede o nick de novo sem perder a partida', async () => {
    let isKnown = false;
    const api = fakeApi({
      'POST /scores': () =>
        isKnown ? [200, { position: 3, best: 500 }] : [404, { error: 'player-not-found' }],
    });
    const ranking = await withNick(api);
    ranking.startMatch();
    expect(await ranking.finishMatch(500)).toBeNull();
    expect(ranking.nick).toBeNull();
    isKnown = true;
    expect(await ranking.saveNick('Raposa')).toEqual({ position: 3, best: 500 });
  });
});

describe('chave do aparelho', () => {
  it('vai em todo pedido e é a mesma na visita seguinte', async () => {
    const api = fakeApi();
    for (let visit = 0; visit < 2; visit++) {
      const ranking = await withNick(api);
      ranking.startMatch();
      await ranking.finishMatch(500);
      await ranking.list();
    }
    expect(api.calls).toHaveLength(8);
    expect(api.calls[0]?.key).toMatch(/^Bearer [0-9a-f]{32}$/);
    expect(new Set(api.calls.map(({ key }) => key)).size).toBe(1);
  });

  it('é diferente em cada aparelho', async () => {
    const api = fakeApi();
    await withNick(api);
    vi.stubGlobal('localStorage', memoryStorage());
    await withNick(api);
    expect(api.calls[0]?.key).not.toBe(api.calls[1]?.key);
  });

  it('com o armazenamento bloqueado, chave e nick valem até fechar a página', async () => {
    const blocked = () => {
      throw new Error('bloqueado');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
    const api = fakeApi();
    const ranking = await withNick(api);
    ranking.startMatch();
    expect(await ranking.finishMatch(500)).toEqual({ position: 1, best: 500 });
    expect(ranking.nick).toBe('Raposa');
    expect(new Set(api.calls.map(({ key }) => key)).size).toBe(1);
  });

  it('uma chave estragada no armazenamento é trocada', async () => {
    localStorage.setItem('jump-geta:player-key', 'estragada');
    const api = fakeApi();
    await withNick(api);
    expect(api.calls[0]?.key).toMatch(/^Bearer [0-9a-f]{32}$/);
  });
});

it('a lista traz os melhores e a própria pessoa', async () => {
  const body = {
    players: [{ position: 1, nick: 'Lua7', score: 900 }],
    me: { position: 101, nick: 'Raposa', score: 10 },
  };
  expect(await new Ranking(API, fakeApi({ 'GET /ranking': [200, body] }).request).list()).toEqual(
    body,
  );
});
