import { test as base } from '@playwright/test';
import { RANKING_URL } from '../src/config';

interface Entry {
  nick: string;
  score: number;
}

interface Body {
  nick?: string;
  score?: number;
  matchId?: string;
}

type Answer = [status: number, body: unknown];

/** API do ranking de mentira. Os testes nunca chamam a de verdade. */
class FakeRanking {
  /** Os outros jogadores. */
  others: Entry[] = [];
  isDown = false;
  /** Recusa que a API dá para as partidas. */
  refusal: string | null = null;
  me: Entry | null = null;
  /** Partidas que começaram e ainda não pontuaram. */
  private readonly matches = new Set<string>();
  private readonly held = new Map<string, Promise<void>>();

  /** Segura a próxima resposta a esse pedido. Devolve quem a solta. */
  hold(request: string): () => void {
    let release: () => void = () => undefined;
    this.held.set(
      request,
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    return release;
  }

  async reply(request: string, key: string | undefined, body: Body | null): Promise<Answer> {
    const isKnown = /^Bearer [0-9a-f]{32}$/.test(key ?? '');
    const answer: Answer = isKnown ? this.answer(request, body) : [401, { error: 'unauthorized' }];
    const held = this.held.get(request);
    this.held.delete(request);
    await held;
    return answer;
  }

  private answer(request: string, body: Body | null): Answer {
    switch (request) {
      case 'POST /matches': {
        const matchId = crypto.randomUUID();
        this.matches.add(matchId);
        return [201, { matchId }];
      }
      case 'PUT /player': {
        const nick = body?.nick ?? '';
        if (this.others.some((other) => other.nick === nick)) return [409, { error: 'nick-taken' }];
        this.me = { nick, score: this.me?.score ?? 0 };
        return [200, { nick }];
      }
      case 'POST /scores':
        if (this.refusal) return [410, { error: this.refusal }];
        if (!this.me) return [404, { error: 'player-not-found' }];
        if (!this.matches.delete(body?.matchId ?? '')) return [404, { error: 'match-not-found' }];
        this.me.score = Math.max(this.me.score, body?.score ?? 0);
        return [200, { position: this.position, best: this.me.score }];
      default: {
        const all = [...this.others, ...(this.me?.score ? [this.me] : [])];
        const players = all
          .sort((a, b) => b.score - a.score)
          .slice(0, 100)
          .map((entry, i) => ({ ...entry, position: i + 1 }));
        const me = this.me?.score ? { ...this.me, position: this.position } : null;
        return [200, { players, me }];
      }
    }
  }

  private get position(): number {
    const score = this.me?.score ?? 0;
    return 1 + this.others.filter((other) => other.score > score).length;
  }
}

export const test = base.extend<{ nick: string | null; ranking: FakeRanking }>({
  /** Nick já salvo no aparelho. Sem ele, o painel do ranking abre na derrota. */
  nick: [null, { option: true }],
  ranking: [
    async ({ page, nick }, use) => {
      const ranking = new FakeRanking();
      if (nick !== null) {
        ranking.me = { nick, score: 0 };
        await page.addInitScript((saved) => {
          localStorage.setItem('jump-geta:nick', saved);
        }, nick);
      }
      await page.route(`${RANKING_URL}/**`, async (route) => {
        const headers = {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST, PUT',
        };
        const request = route.request();
        if (ranking.isDown) return route.abort();
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        const [status, json] = await ranking.reply(
          `${request.method()} ${new URL(request.url()).pathname}`,
          request.headers().authorization,
          request.postDataJSON() as Body | null,
        );
        return route.fulfill({ status, json, headers });
      });
      await use(ranking);
    },
    { auto: true },
  ],
});
