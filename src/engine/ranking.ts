import { loadNick, loadPlayerKey, saveNick } from './storage';

export interface RankingEntry {
  readonly position: number;
  readonly nick: string;
  readonly score: number;
}

export interface RankingList {
  readonly players: readonly RankingEntry[];
  /** `null` se a pessoa ainda não pontuou. */
  readonly me: RankingEntry | null;
}

export type RankingProblem =
  'offline' | 'match-expired' | 'rejected' | 'nick-invalid' | 'nick-blocked' | 'nick-taken';

export type MatchResult = { readonly position: number; readonly best: number } | RankingProblem;

/** Recusas da API e o que elas significam para quem joga. As outras contam como fora do ar. */
const PROBLEMS: Readonly<Record<string, RankingProblem>> = {
  'nick-invalid': 'nick-invalid',
  'nick-blocked': 'nick-blocked',
  'nick-taken': 'nick-taken',
  'match-expired': 'match-expired',
  // A API apaga as partidas antigas, então a que sumiu também demorou demais.
  'match-not-found': 'match-expired',
  'match-used': 'rejected',
  'score-too-high': 'rejected',
};

/** Tempo máximo de espera por uma resposta, em ms. */
const PATIENCE = 5000;

interface Match {
  readonly id: string;
  readonly score: number;
}

type Reply<T> = { readonly data: T } | { readonly error: string };

/**
 * Conversa com a API do ranking. Nenhum método lança erro: sem internet, a partida só não
 * pontua.
 */
export class Ranking {
  private readonly playerKey = loadPlayerKey();
  private savedNick = loadNick();
  /** Código da partida atual. `null` se a API não respondeu. */
  private matchId: Promise<string | null> = Promise.resolve(null);
  /** Melhor partida da visita que ainda espera a pessoa escolher um nick. */
  private waiting: Match | null = null;

  constructor(
    private readonly url: string,
    private readonly request: typeof fetch = (...args) => fetch(...args),
  ) {}

  get nick(): string | null {
    return this.savedNick;
  }

  /** Avisa que a partida começou. O jogo não espera a resposta. */
  startMatch(): void {
    this.matchId = this.call<{ matchId: string }>('POST', '/matches').then((reply) =>
      'data' in reply ? reply.data.matchId : null,
    );
  }

  /** Envia os pontos. Devolve `null` se a pessoa ainda não tem nick: a partida fica guardada. */
  async finishMatch(score: number): Promise<MatchResult | null> {
    const id = await this.matchId;
    return id === null ? 'offline' : this.send({ id, score });
  }

  /** Salva o nick e envia a partida guardada. Devolve `null` se não havia nenhuma. */
  async saveNick(nick: string): Promise<MatchResult | null> {
    const reply = await this.call<{ nick: string }>('PUT', '/player', { nick: nick.trim() });
    if ('error' in reply) return PROBLEMS[reply.error] ?? 'offline';
    this.setNick(reply.data.nick);
    const match = this.waiting;
    this.waiting = null;
    return match && this.send(match);
  }

  async list(): Promise<RankingList | 'offline'> {
    const reply = await this.call<RankingList>('GET', '/ranking');
    return 'data' in reply ? reply.data : 'offline';
  }

  private async send(match: Match): Promise<MatchResult | null> {
    if (this.savedNick === null) return this.keep(match);
    const reply = await this.call<{ position: number; best: number }>('POST', '/scores', {
      matchId: match.id,
      score: match.score,
    });
    if ('data' in reply) return reply.data;
    if (reply.error !== 'player-not-found') return PROBLEMS[reply.error] ?? 'offline';
    this.setNick(null);
    return this.keep(match);
  }

  private keep(match: Match): null {
    if (!this.waiting || match.score > this.waiting.score) this.waiting = match;
    return null;
  }

  private setNick(nick: string | null): void {
    this.savedNick = nick;
    saveNick(nick);
  }

  private async call<T>(method: string, path: string, body?: object): Promise<Reply<T>> {
    try {
      const response = await this.request(this.url + path, {
        method,
        headers: {
          Authorization: `Bearer ${this.playerKey}`,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(PATIENCE),
      });
      const reply = (await response.json()) as T & { error?: string };
      return response.ok ? { data: reply } : { error: reply.error ?? 'offline' };
    } catch {
      return { error: 'offline' };
    }
  }
}
