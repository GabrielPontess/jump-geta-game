import { test as base } from '@playwright/test';
import { RANKING_URL } from '../src/config';

interface Entry {
  nick: string;
  score: number;
}

/** API do ranking de mentira. Os testes nunca chamam a de verdade. */
class FakeRanking {
  /** Os outros jogadores. */
  others: Entry[] = [];
  isDown = false;
  /** Recusa que a API dá para as partidas. */
  refusal: string | null = null;
  me: Entry | null = null;

  answer(request: string, body: { nick?: string; score?: number } | null): [number, unknown] {
    switch (request) {
      case 'POST /matches':
        return [201, { matchId: 'partida' }];
      case 'PUT /player': {
        const nick = body?.nick ?? '';
        if (this.others.some((other) => other.nick === nick)) return [409, { error: 'nick-taken' }];
        this.me = { nick, score: this.me?.score ?? 0 };
        return [200, { nick }];
      }
      case 'POST /scores':
        if (this.refusal) return [410, { error: this.refusal }];
        if (!this.me) return [404, { error: 'player-not-found' }];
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

export const test = base.extend<{ ranking: FakeRanking }>({
  ranking: [
    async ({ page }, use) => {
      const ranking = new FakeRanking();
      await page.route(`${RANKING_URL}/**`, async (route) => {
        const headers = {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          'Access-Control-Allow-Methods': 'GET, POST, PUT',
        };
        const request = route.request();
        if (ranking.isDown) return route.abort();
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        const [status, json] = ranking.answer(
          `${request.method()} ${new URL(request.url()).pathname}`,
          request.postDataJSON() as { nick?: string; score?: number } | null,
        );
        return route.fulfill({ status, json, headers });
      });
      await use(ranking);
    },
    { auto: true },
  ],
});
