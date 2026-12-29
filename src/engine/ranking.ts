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

export type NickProblem = 'offline' | 'nick-invalid' | 'nick-blocked' | 'nick-taken';

export type MatchProblem =
  /** A API não respondeu no início, e sem o código a partida não pontua. */
  | 'not-started'
  /** O envio falhou. A partida continua guardada. */
  | 'pending'
  | 'match-expired'
  | 'rejected'
  /** A API não conhece mais a pessoa, que precisa escolher o nick de novo. */
  | 'nick-lost';

export type MatchResult = { readonly position: number; readonly best: number } | MatchProblem;

/** Recusas da API e o que elas significam para quem joga. As outras contam como fora do ar. */
const NICK_PROBLEMS: Readonly<Record<string, NickProblem>> = {
  'nick-invalid': 'nick-invalid',
  'nick-blocked': 'nick-blocked',
  'nick-taken': 'nick-taken',
};
const MATCH_PROBLEMS: Readonly<Record<string, MatchProblem>> = {
  'match-expired': 'match-expired',
  // A API apaga as partidas antigas, então a que sumiu também demorou demais.
  'match-not-found': 'match-expired',
  'match-used': 'rejected',
  'score-too-high': 'rejected',
};

/** Tempo máximo de espera por uma resposta, em ms. */
const PATIENCE = 5000;
/** Tempo que a API aceita entre o início da partida e o envio dos pontos, em ms. Conta as pausas. */
const MATCH_LIFETIME = 10 * 60 * 60_000;

interface Match {
  readonly id: string;
  readonly score: number;
  readonly startedAt: number;
  wasSent: boolean;
}

type Reply<T> = { readonly data: T } | { readonly error: string };

/**
 * Conversa com a API do ranking. Nenhum método lança erro: sem internet, a partida espera ou
 * não pontua, e o jogo segue.
 */
export class Ranking {
  private readonly playerKey = loadPlayerKey();
  /** Cópia do nick, para quando o navegador não deixa salvar. */
  private savedNick = loadNick();
  private isNickLost = false;
  /** Partida atual. O código é `null` se a API não respondeu. */
  private current: { startedAt: number; id: Promise<string | null> } | null = null;
  /** Partidas que esperam o nick ou a conexão voltar. */
  private pending: Match[] = [];
  private sending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly url: string,
    private readonly request: typeof fetch = (...args) => fetch(...args),
  ) {}

  /** Lê sempre do aparelho, porque a pessoa pode ter escolhido o nick em outra aba. */
  get nick(): string | null {
    return loadNick() ?? this.savedNick;
  }

  /** Se alguma partida ainda não chegou. Ela só fica na memória, e recarregar a perderia. */
  get isWaiting(): boolean {
    return this.pending.length > 0;
  }

  /** Avisa que a partida começou. O jogo não espera a resposta. */
  startMatch(): void {
    const id = this.call<{ matchId: string }>('POST', '/matches').then((reply) =>
      'data' in reply ? reply.data.matchId : null,
    );
    this.current = { startedAt: Date.now(), id };
  }

  /** Envia os pontos. Devolve `null` se a pessoa ainda não tem nick: a partida fica guardada. */
  async finishMatch(score: number): Promise<MatchResult | null> {
    const { current } = this;
    const id = await current?.id;
    if (!current || !id) return 'not-started';
    this.pending.push({ id, score, startedAt: current.startedAt, wasSent: false });
    return this.sendPending();
  }

  /** Envia o que estava guardado. Devolve `null` se não havia nada ou se ainda falta o nick. */
  sendPending(): Promise<MatchResult | null> {
    // Um envio por vez, para a mesma partida não ir duas vezes.
    const result = this.sending.then(() => this.sendAll());
    this.sending = result;
    return result;
  }

  /** Devolve por que o nick não foi salvo, ou `null` se deu certo. */
  async saveNick(nick: string): Promise<NickProblem | null> {
    const reply = await this.call<{ nick: string }>('PUT', '/player', { nick: nick.trim() });
    if ('error' in reply) return NICK_PROBLEMS[reply.error] ?? 'offline';
    this.setNick(reply.data.nick);
    return null;
  }

  async list(): Promise<RankingList | 'offline'> {
    const reply = await this.call<RankingList>('GET', '/ranking');
    return 'data' in reply ? reply.data : 'offline';
  }

  /** Da melhor para a pior. A API só guarda a melhor, então basta uma ser aceita. */
  private async sendAll(): Promise<MatchResult | null> {
    const matches = [...this.pending].sort((a, b) => b.score - a.score);
    let result: MatchResult | null = null;
    for (const match of matches) {
      if (this.nick === null) return this.isNickLost ? 'nick-lost' : null;
      result = await this.send(match);
      if (result === 'pending' || result === 'nick-lost') return result;
      const done = typeof result === 'object' ? matches : [match];
      this.pending = this.pending.filter((other) => !done.includes(other));
      if (typeof result === 'object') return result;
    }
    return result;
  }

  private async send(match: Match): Promise<MatchResult> {
    if (Date.now() - match.startedAt > MATCH_LIFETIME) return 'match-expired';
    const isRetry = match.wasSent;
    match.wasSent = true;
    const body = { matchId: match.id, score: match.score };
    const reply = await this.call<{ position: number; best: number }>('POST', '/scores', body);
    if ('data' in reply) return reply.data;
    if (reply.error === 'player-not-found') {
      this.setNick(null);
      return 'nick-lost';
    }
    if (reply.error === 'match-used' && isRetry) {
      // Da outra vez os pontos chegaram, e só a resposta se perdeu.
      const list = await this.list();
      if (list === 'offline' || !list.me) return 'pending';
      return { position: list.me.position, best: list.me.score };
    }
    return MATCH_PROBLEMS[reply.error] ?? 'pending';
  }

  private setNick(nick: string | null): void {
    this.savedNick = nick;
    this.isNickLost = nick === null;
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
        // O que a pessoa enviou chega mesmo se ela fechar a página logo depois.
        keepalive: body !== undefined,
        signal: AbortSignal.timeout(PATIENCE),
      });
      const reply = (await response.json()) as T & { error?: string };
      return response.ok ? { data: reply } : { error: reply.error ?? 'offline' };
    } catch {
      return { error: 'offline' };
    }
  }
}
