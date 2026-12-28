import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ranking } from '../src/engine/ranking';

const API = 'https://api.test';
const HOUR = 60 * 60_000;

type Reply = [status: number, body: unknown];
type Answer = Reply | 'offline';
type Answers = Record<string, Answer | (() => Answer | Promise<Answer>)>;

/**
 * API de mentira, com as regras da verdadeira: a partida vale por 10 h e pontua uma vez só.
 * `answers` troca a resposta de um pedido. Todos ficam anotados.
 */
function fakeApi(answers: Answers = {}) {
  const calls: { request: string; body: unknown; key: string | null; keepalive: boolean }[] = [];
  const matches = new Map<string, { startedAt: number; isUsed: boolean }>();
  let nick: string | null = null;
  let best = 0;

  const score = (body: { matchId: string; score: number }): Reply => {
    const match = matches.get(body.matchId);
    if (!match) return [404, { error: 'match-not-found' }];
    if (nick === null) return [404, { error: 'player-not-found' }];
    if (match.isUsed) return [409, { error: 'match-used' }];
    if (Date.now() - match.startedAt > 10 * HOUR) return [410, { error: 'match-expired' }];
    match.isUsed = true;
    best = Math.max(best, body.score);
    return [200, { position: 1, best }];
  };
  const answerFor = (name: string, body: unknown): Reply => {
    switch (name) {
      case 'POST /matches': {
        const matchId = `m${matches.size + 1}`;
        matches.set(matchId, { startedAt: Date.now(), isUsed: false });
        return [201, { matchId }];
      }
      case 'POST /scores':
        return score(body as { matchId: string; score: number });
      case 'PUT /player':
        nick = (body as { nick: string }).nick;
        return [200, { nick }];
      default: {
        const me = nick !== null && best > 0 ? { position: 1, nick, score: best } : null;
        return [200, { players: me ? [me] : [], me }];
      }
    }
  };
  const request: typeof fetch = async (input, init) => {
    const name = `${init?.method ?? 'GET'} ${(input as string).replace(API, '')}`;
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    const key = new Headers(init?.headers).get('Authorization');
    calls.push({ request: name, body, key, keepalive: init?.keepalive ?? false });
    const custom = answers[name];
    const reply = typeof custom === 'function' ? await custom() : custom;
    if (reply === 'offline') throw new TypeError('sem rede');
    const [status, json] = reply ?? answerFor(name, body);
    return Response.json(json, { status });
  };
  const sent = (name: string) => calls.filter((call) => call.request === name);
  return { request, answers, answerFor, calls, sent };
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
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const wait = (hours: number) => vi.setSystemTime(Date.now() + hours * HOUR);

async function withNick(api: ReturnType<typeof fakeApi>): Promise<Ranking> {
  const ranking = new Ranking(API, api.request);
  await ranking.saveNick('Raposa');
  return ranking;
}

function play(ranking: Ranking, score: number) {
  ranking.startMatch();
  return ranking.finishMatch(score);
}

describe('partida', () => {
  it('avisa o início e envia os pontos com o código da partida', async () => {
    const api = fakeApi();
    expect(await play(await withNick(api), 500)).toEqual({ position: 1, best: 500 });
    expect(api.sent('POST /scores')).toMatchObject([{ body: { matchId: 'm1', score: 500 } }]);
  });

  it('a partida que ficou horas em pausa pontua', async () => {
    const ranking = await withNick(fakeApi());
    ranking.startMatch();
    wait(3);
    expect(await ranking.finishMatch(500)).toEqual({ position: 1, best: 500 });
  });

  it('os pontos chegam mesmo se a pessoa fechar a página', async () => {
    const api = fakeApi();
    await play(await withNick(api), 500);
    expect(api.sent('POST /scores')).toMatchObject([{ keepalive: true }]);
  });

  it('a derrota espera a resposta do início, em internet lenta', async () => {
    let answer: () => void = () => undefined;
    const slow = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const api = fakeApi({
      'POST /matches': () => slow.then(() => api.answerFor('POST /matches', null)),
    });
    const ranking = await withNick(api);
    const result = play(ranking, 500);
    expect(api.sent('POST /scores')).toHaveLength(0);
    answer();
    expect(await result).toEqual({ position: 1, best: 500 });
  });

  it('desiste de esperar em 5 s', async () => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort();
      }, ms);
      return controller.signal;
    });
    const silent: typeof fetch = (_, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new Error('desistiu'));
        });
      });
    const done = vi.fn();
    void play(new Ranking(API, silent), 500).then(done);
    await vi.advanceTimersByTimeAsync(4900);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalledWith('not-started');
  });

  it('se o início falhar, avisa, e a partida seguinte volta a pontuar', async () => {
    const api = fakeApi({ 'POST /matches': 'offline' });
    const ranking = await withNick(api);
    expect(await play(ranking, 500)).toBe('not-started');
    expect(api.sent('POST /scores')).toHaveLength(0);
    delete api.answers['POST /matches'];
    expect(await play(ranking, 600)).toEqual({ position: 1, best: 600 });
  });

  it('uma partida nova não troca o código da que acabou', async () => {
    const api = fakeApi();
    const ranking = await withNick(api);
    const first = play(ranking, 500);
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
  ])('a recusa %s vira aviso e não é reenviada', async (error, status, problem) => {
    const api = fakeApi({ 'POST /scores': [status, { error }] });
    const ranking = await withNick(api);
    expect(await play(ranking, 500)).toBe(problem);
    expect(await ranking.sendPending()).toBeNull();
    expect(api.sent('POST /scores')).toHaveLength(1);
  });

  it('resposta que não é da API conta como fora do ar', async () => {
    const page = () => Promise.resolve(new Response('<h1>502</h1>', { status: 502 }));
    const ranking = new Ranking(API, page);
    expect(await play(ranking, 500)).toBe('not-started');
    expect(await ranking.list()).toBe('offline');
    expect(await ranking.saveNick('Raposa')).toBe('offline');
  });
});

describe('partida que espera', () => {
  it.each([['offline' as const], [[429, { error: 'too-many-requests' }] as Answer]])(
    'se o envio falhar (%j), fica para depois',
    async (failure) => {
      const api = fakeApi({ 'POST /scores': failure });
      const ranking = await withNick(api);
      expect(await play(ranking, 500)).toBe('pending');
      expect(await ranking.sendPending()).toBe('pending');
      delete api.answers['POST /scores'];
      expect(await ranking.sendPending()).toEqual({ position: 1, best: 500 });
      expect(await ranking.sendPending()).toBeNull();
    },
  );

  it('a derrota seguinte reenvia a melhor', async () => {
    const api = fakeApi({ 'POST /scores': 'offline' });
    const ranking = await withNick(api);
    await play(ranking, 700);
    delete api.answers['POST /scores'];
    expect(await play(ranking, 300)).toEqual({ position: 1, best: 700 });
  });

  it('se a API gravou e só a resposta se perdeu, mostra a posição', async () => {
    const api = fakeApi();
    const ranking = await withNick(api);
    api.answers['POST /scores'] = () => {
      api.answerFor('POST /scores', { matchId: 'm1', score: 500 });
      return 'offline';
    };
    expect(await play(ranking, 500)).toBe('pending');
    delete api.answers['POST /scores'];
    expect(await ranking.sendPending()).toEqual({ position: 1, best: 500 });
    expect(await ranking.sendPending()).toBeNull();
  });

  it('dois envios ao mesmo tempo não mandam a partida duas vezes', async () => {
    const api = fakeApi({ 'POST /scores': 'offline' });
    const ranking = await withNick(api);
    await play(ranking, 500);
    delete api.answers['POST /scores'];
    const results = await Promise.all([ranking.sendPending(), ranking.sendPending()]);
    expect(results).toEqual([{ position: 1, best: 500 }, null]);
  });
});

describe('nick', () => {
  it('sem nick, guarda as partidas e envia a melhor quando a pessoa escolhe um', async () => {
    const api = fakeApi();
    const ranking = new Ranking(API, api.request);
    for (const score of [300, 700, 200]) expect(await play(ranking, score)).toBeNull();
    expect(api.sent('POST /scores')).toHaveLength(0);
    expect(await ranking.saveNick('Raposa')).toBeNull();
    expect(await ranking.sendPending()).toEqual({ position: 1, best: 700 });
    expect(api.sent('POST /scores')).toMatchObject([{ body: { matchId: 'm2', score: 700 } }]);
    // A API guarda só o melhor resultado, então as outras não precisam ir.
    expect(await ranking.sendPending()).toBeNull();
  });

  it('se a melhor já venceu, envia a melhor que ainda vale', async () => {
    const api = fakeApi();
    const ranking = new Ranking(API, api.request);
    await play(ranking, 700);
    wait(8);
    await play(ranking, 650);
    await play(ranking, 100);
    wait(3);
    await ranking.saveNick('Raposa');
    expect(await ranking.sendPending()).toEqual({ position: 1, best: 650 });
  });

  it('se todas venceram, avisa', async () => {
    const ranking = new Ranking(API, fakeApi().request);
    await play(ranking, 700);
    wait(11);
    await ranking.saveNick('Raposa');
    expect(await ranking.sendPending()).toBe('match-expired');
  });

  it('fica salvo no aparelho, como a API devolveu', async () => {
    const api = fakeApi();
    const ranking = new Ranking(API, api.request);
    expect(ranking.nick).toBeNull();
    await ranking.saveNick('  José ');
    expect(api.sent('PUT /player')).toMatchObject([{ body: { nick: 'José' } }]);
    expect(ranking.nick).toBe('José');
    expect(new Ranking(API, api.request).nick).toBe('José');
  });

  it('vale também nas outras abas abertas', async () => {
    const api = fakeApi();
    const other = new Ranking(API, api.request);
    await withNick(api);
    expect(other.nick).toBe('Raposa');
    expect(await play(other, 500)).toEqual({ position: 1, best: 500 });
  });

  it.each([
    ['nick-invalid', 422],
    ['nick-blocked', 422],
    ['nick-taken', 409],
  ])('com %s, mantém o nick anterior e a partida guardada', async (error, status) => {
    const api = fakeApi({ 'PUT /player': [status, { error }] });
    const ranking = new Ranking(API, api.request);
    await play(ranking, 500);
    expect(await ranking.saveNick('Raposa')).toBe(error);
    expect(ranking.nick).toBeNull();
    delete api.answers['PUT /player'];
    expect(await ranking.saveNick('Lua7')).toBeNull();
    expect(await ranking.sendPending()).toEqual({ position: 1, best: 500 });
  });

  it('se a API não conhece mais a pessoa, pede o nick de novo sem perder a partida', async () => {
    localStorage.setItem('jump-geta:nick', 'Raposa');
    const ranking = new Ranking(API, fakeApi().request);
    expect(await play(ranking, 500)).toBe('nick-lost');
    expect(ranking.nick).toBeNull();
    expect(await play(ranking, 400)).toBe('nick-lost');
    await ranking.saveNick('Raposa');
    expect(await ranking.sendPending()).toEqual({ position: 1, best: 500 });
  });
});

describe('chave do aparelho', () => {
  it('vai em todo pedido e é a mesma na visita seguinte', async () => {
    const api = fakeApi();
    for (let visit = 0; visit < 2; visit++) {
      const ranking = await withNick(api);
      await play(ranking, 500);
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
    expect(await play(ranking, 500)).toEqual({ position: 1, best: 500 });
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
