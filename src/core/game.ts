import { GEMS, KATANA, OBSTACLES, POINTS_PER_SECOND, RESTART_DELAY, RESUME_DELAY } from '../config';
import { overlaps } from './collision';
import { speedAt } from './difficulty';
import { addGain, ageGains, type Gain } from './gains';
import { GemField, type Gem } from './gems';
import { obstacleHitbox, ObstacleField, type Obstacle, type Random } from './obstacles';
import { Player } from './player';

export type Phase = 'ready' | 'playing' | 'paused' | 'resuming' | 'gameOver';
export type GameEvent =
  | 'started'
  | 'resumed'
  | 'jumped'
  | 'doubleJumped'
  | 'gemCollected'
  | 'goldCollected'
  | 'recordBeaten'
  | 'slashed'
  | 'charged'
  | 'died';

/** O último corte da partida. */
export interface Slash {
  /** O que a katana cortou, na posição da batida. */
  readonly obstacles: readonly Obstacle[];
  /** Distância da partida no instante do corte. */
  readonly distance: number;
  /** Segundos desde que o tempo voltou a andar. */
  elapsed: number;
}

interface GameOptions {
  best?: number;
  random?: Random;
  /** Segundos de partida já contados no começo, para testar o que só aparece mais à frente. */
  headStart?: number;
}

/**
 * Regras do jogo, sem DOM, canvas ou áudio. Quem usa a classe chama `press` e `update`
 * e reage aos eventos devolvidos.
 */
export class Game {
  phase: Phase = 'ready';
  best: number;
  isNewBest = false;
  player = new Player();
  /** Distância total percorrida. Move o cenário. */
  distance = 0;
  /** Segundos desde a derrota. */
  sinceGameOver = 0;
  /** Segundos que faltam para voltar da pausa. */
  countdown = 0;
  /** Gemas recolhidas na partida. */
  gemCount = 0;
  slash: Slash | null = null;
  /** Pontos de cortes e gemas que ainda sobem na tela. */
  gains: readonly Gain[] = [];

  private readonly random: Random;
  private readonly headStart: number;
  private field: ObstacleField;
  private gemField: GemField;
  private elapsed = 0;
  /** Pontos de cortes e gemas na partida. */
  private extraPoints = 0;
  private freezeLeft = 0;
  private rechargeLeft = 0;

  constructor({ best = 0, random = Math.random, headStart = 0 }: GameOptions = {}) {
    this.best = best;
    this.random = random;
    this.headStart = headStart;
    this.field = new ObstacleField(random);
    this.gemField = new GemField(random);
  }

  get score(): number {
    return Math.floor(this.elapsed * POINTS_PER_SECOND) + this.extraPoints;
  }

  get speed(): number {
    return speedAt(this.elapsed);
  }

  get obstacles(): readonly Obstacle[] {
    return this.field.items;
  }

  get gems(): readonly Gem[] {
    return this.gemField.items;
  }

  /** Carga da katana, de 0 a 1. Só corta com 1. */
  get charge(): number {
    return 1 - this.rechargeLeft / KATANA.recharge;
  }

  /** O mundo está parado no instante do corte. */
  get isFrozen(): boolean {
    return this.freezeLeft > 0;
  }

  get isSlashing(): boolean {
    return this.slash !== null && this.slash.elapsed < KATANA.slashDuration;
  }

  get canRestart(): boolean {
    return this.phase === 'gameOver' && this.sinceGameOver >= RESTART_DELAY;
  }

  /** O jogo tem um comando só. O efeito depende da fase. */
  press(): GameEvent[] {
    switch (this.phase) {
      case 'ready':
        return this.start();
      case 'playing':
        return this.jump();
      case 'paused':
        this.phase = 'resuming';
        this.countdown = RESUME_DELAY;
        return [];
      case 'resuming':
        return [];
      case 'gameOver':
        return this.canRestart ? this.start() : [];
    }
  }

  pause(): void {
    if (this.phase === 'playing' || this.phase === 'resuming') this.phase = 'paused';
  }

  /** Troca a partida pausada por uma nova. */
  restart(): GameEvent[] {
    return this.phase === 'paused' ? this.start() : [];
  }

  /** Deixa a partida pausada e volta para a tela de início. */
  quit(): void {
    if (this.phase !== 'paused') return;
    this.clear();
    this.phase = 'ready';
  }

  update(dt: number): GameEvent[] {
    if (this.phase === 'gameOver') {
      this.sinceGameOver += dt;
      this.gains = ageGains(this.gains, dt);
      this.player.update(dt);
      return [];
    }
    if (this.phase === 'resuming') return this.countDown(dt);
    return this.phase === 'playing' ? this.advance(dt) : [];
  }

  private countDown(dt: number): GameEvent[] {
    this.countdown -= dt;
    if (this.countdown > 0) return [];
    this.phase = 'playing';
    return ['resumed'];
  }

  private jump(): GameEvent[] {
    const jump = this.player.jump();
    if (!jump) return [];
    return [jump === 'double' ? 'doubleJumped' : 'jumped'];
  }

  private start(): GameEvent[] {
    this.clear(this.headStart);
    this.phase = 'playing';
    return ['started'];
  }

  /** Apaga tudo o que é da partida. O recorde e a posição do cenário ficam. */
  private clear(elapsed = 0): void {
    this.player = new Player();
    this.field = new ObstacleField(this.random, elapsed);
    this.gemField = new GemField(this.random);
    this.elapsed = elapsed;
    this.extraPoints = 0;
    this.gemCount = 0;
    this.slash = null;
    this.gains = [];
    this.freezeLeft = 0;
    this.rechargeLeft = 0;
    this.sinceGameOver = 0;
    this.isNewBest = false;
  }

  private advance(dt: number): GameEvent[] {
    if (this.isFrozen) {
      this.freezeLeft = Math.max(0, this.freezeLeft - dt);
      return [];
    }
    const events: GameEvent[] = [];
    if (this.slash) this.slash.elapsed += dt;
    this.gains = ageGains(this.gains, dt);
    if (this.recharge(dt)) events.push('charged');
    this.elapsed += dt;
    this.distance += this.speed * dt;
    if (this.player.update(dt)) events.push('jumped');
    this.gemField.update(dt, this.speed);
    const spawned = this.field.update(dt, this.speed, this.score);
    if (spawned) this.gemField.spawnOver(spawned, this.speed);

    // Quem bate não leva a gema do mesmo instante.
    const hits = this.obstacles.filter((o) => overlaps(this.player.hitbox, obstacleHitbox(o)));
    const canCut = this.charge === 1;
    const isDead = hits.length > 0 && !canCut;
    if (hits.length > 0 && canCut) {
      this.cut(hits);
      events.push('slashed');
    }
    if (!isDead) events.push(...this.collectGems());

    if (this.score > this.best) {
      // Na primeira partida não há recorde a bater, então não há o que comemorar.
      if (!this.isNewBest && this.best > 0) events.push('recordBeaten');
      this.isNewBest = true;
      this.best = this.score;
    }

    if (isDead) {
      this.phase = 'gameOver';
      this.player.die();
      events.push('died');
    }
    return events;
  }

  /** Devolve se a katana acabou de carregar. */
  private recharge(dt: number): boolean {
    if (this.rechargeLeft === 0) return false;
    this.rechargeLeft = Math.max(0, this.rechargeLeft - dt);
    return this.rechargeLeft === 0;
  }

  private cut(hits: readonly Obstacle[]): void {
    const obstacles = this.field.cut(hits);
    this.slash = { obstacles, distance: this.distance, elapsed: 0 };
    this.freezeLeft = KATANA.freeze;
    this.rechargeLeft = KATANA.recharge;
    for (const obstacle of obstacles) {
      const { cutPoints } = OBSTACLES[obstacle.kind];
      const { x, y, width, height } = obstacleHitbox(obstacle);
      if (cutPoints > 0) this.earn(cutPoints, x + width / 2, y + height);
    }
  }

  /** Soma ao placar e mostra o valor a partir deste ponto. */
  private earn(points: number, x: number, altitude: number): void {
    this.extraPoints += points;
    this.gains = addGain(this.gains, { points, x, altitude });
  }

  private collectGems(): GameEvent[] {
    return this.gemField.collect(this.player.hitbox).map(({ kind, x, altitude }) => {
      this.gemCount++;
      this.earn(GEMS.kinds[kind].points, x + GEMS.width / 2, altitude + GEMS.height);
      return kind === 'gold' ? 'goldCollected' : 'gemCollected';
    });
  }
}
