import { DIFFICULTY, GEMS, OBSTACLES, PLAYER, WORLD } from '../config';
import { hitboxAt, type Hitbox, type Rect } from './collision';
import { minGap } from './difficulty';

export type ObstacleKind = keyof typeof OBSTACLES;

export interface Obstacle {
  readonly kind: ObstacleKind;
  readonly x: number;
}

interface ObstacleSpec {
  readonly width: number;
  readonly height: number;
  readonly altitude: number;
  readonly ownSpeed: number;
  readonly hitbox: Hitbox;
  readonly attack?: {
    readonly windup: number;
    readonly at: number;
    readonly length: number;
    readonly reach: number;
  };
  readonly leap?: { readonly at: number; readonly length: number; readonly height: number };
  readonly fall?: { readonly length: number; readonly height: number };
}

/** Os mesmos números de `OBSTACLES`, para ler o que só alguns têm. */
export const SPECS: Readonly<Record<ObstacleKind, ObstacleSpec>> = OBSTACLES;

/** Devolve um número em [0, 1), como `Math.random`. */
export type Random = () => number;

/**
 * Onde os obstáculos nascem. Fica fora da tela mais larga e é igual para todos, então o
 * formato da tela não muda a partida.
 */
export const SPAWN_X = WORLD.maxWidth + WORLD.spawnMargin;

const KINDS = Object.keys(OBSTACLES) as ObstacleKind[];
const GEM_HOSTS: readonly ObstacleKind[] = GEMS.over;

const PLAYER_FRONT = PLAYER.x + PLAYER.hitbox.offsetX + PLAYER.hitbox.width;

/** Quanto falta para o corpo do obstáculo encostar em Ceci. Fica negativa depois que ele passa. */
export function distanceToPlayer({ kind, x }: Obstacle): number {
  return x + SPECS[kind].hitbox.offsetX - PLAYER_FRONT;
}

/** Parte do salto já feita: até 0 ainda corre, em 1 volta ao chão. */
export function leapProgress(obstacle: Obstacle): number {
  const { leap } = SPECS[obstacle.kind];
  return leap ? Math.min(1, (leap.at - distanceToPlayer(obstacle)) / leap.length) : 0;
}

/** Altura da base do desenho em relação ao chão. */
export function obstacleAltitude(obstacle: Obstacle): number {
  const { altitude, leap, fall } = SPECS[obstacle.kind];
  if (fall) {
    const left = Math.min(1, Math.max(0, distanceToPlayer(obstacle) / fall.length));
    return altitude + fall.height * left;
  }
  const progress = Math.max(0, leapProgress(obstacle));
  return altitude + 4 * (leap?.height ?? 0) * progress * (1 - progress);
}

export function obstacleHitbox(obstacle: Obstacle): Rect {
  const { hitbox, attack } = SPECS[obstacle.kind];
  const area = hitboxAt(obstacle.x, obstacleAltitude(obstacle), hitbox);
  if (!attack || distanceToPlayer(obstacle) > attack.at) return area;
  return { ...area, x: area.x - attack.reach, width: area.width + attack.reach };
}

/** Distância entre a arqueira e a flecha que acaba de sair do arco. */
const BOW_OFFSET = -68;

/** Move os obstáculos, solta as flechas das arqueiras e descarta o que saiu da tela. */
export function moveObstacles(
  items: readonly Obstacle[],
  dt: number,
  speed: number,
): readonly Obstacle[] {
  return items
    .flatMap((before): Obstacle[] => {
      const { kind } = before;
      const moved = { kind, x: before.x - (speed + OBSTACLES[kind].ownSpeed) * dt };
      const { at } = OBSTACLES.archer.attack;
      const shoots =
        kind === 'archer' && distanceToPlayer(before) > at && distanceToPlayer(moved) <= at;
      return shoots ? [moved, { kind: 'arrow', x: moved.x + BOW_OFFSET }] : [moved];
    })
    .filter(({ kind, x }) => x + OBSTACLES[kind].width > 0);
}

/**
 * Distância extra antes de um obstáculo, por dois motivos:
 * - os que correm se aproximam do obstáculo da frente no caminho até o jogador;
 * - os altos exigem começar o pulo mais cedo.
 */
function approachGap(kind: ObstacleKind, speed: number): number {
  const { ownSpeed, leadTime } = OBSTACLES[kind];
  const catchUp = ((SPAWN_X - PLAYER.x) * ownSpeed) / (speed + ownSpeed);
  return catchUp + leadTime * speed;
}

/** O primeiro nasce mais perto, para a partida não começar com uma espera longa. */
function firstX(kind: ObstacleKind, speed: number): number {
  const approach = speed + OBSTACLES[kind].ownSpeed;
  return Math.min(SPAWN_X, PLAYER.x + approach * DIFFICULTY.firstArrival);
}

export class ObstacleField {
  items: readonly Obstacle[] = [];
  /** Distância que falta percorrer até o próximo obstáculo entrar. */
  private untilNext = 0;
  private isFirst = true;
  /** Inimigos dos marcos que já estrearam. */
  private readonly introduced = new Set<ObstacleKind>();
  private nextKind: ObstacleKind;

  constructor(
    private readonly random: Random,
    private elapsed = 0,
  ) {
    this.nextKind = this.pickKind(0);
  }

  /** Devolve o obstáculo que acabou de entrar, se houver. */
  update(dt: number, speed: number, score = 0): Obstacle | null {
    this.elapsed += dt;
    this.items = moveObstacles(this.items, dt, speed);

    this.untilNext -= speed * dt;
    return this.untilNext <= 0 ? this.spawn(speed, score) : null;
  }

  /**
   * Tira o que a katana cortou e devolve tudo o que caiu. A flecha leva a arqueira junto,
   * porque ela chega logo depois, sem tempo para mais um pulo.
   */
  cut(hits: readonly Obstacle[]): readonly Obstacle[] {
    const hasArrow = hits.some(({ kind }) => kind === 'arrow');
    const gone = this.items.filter(
      (obstacle) => hits.includes(obstacle) || (hasArrow && obstacle.kind === 'archer'),
    );
    this.items = this.items.filter((obstacle) => !gone.includes(obstacle));
    return gone;
  }

  private spawn(speed: number, score: number): Obstacle {
    const kind = this.nextKind;
    const obstacle = { kind, x: this.isFirst ? firstX(kind, speed) : SPAWN_X };
    this.isFirst = false;
    this.items = [...this.items, obstacle];

    const extra = this.random() * DIFFICULTY.maxExtraTime * speed;
    this.nextKind = this.pickKind(score);
    this.untilNext =
      OBSTACLES[kind].width + minGap(speed) + extra + approachGap(this.nextKind, speed);
    return obstacle;
  }

  /**
   * Quem acabou de ser liberado por pontos passa na frente. Fora isso, é um sorteio em que os
   * inimigos dos marcos dividem a vez com os outros, sem tirar a de quem tem gemas: assim a
   * pontuação possível não muda.
   */
  private pickKind(score: number): ObstacleKind {
    // Sorteia mesmo quando há estreia, para ela não mudar o resto da sequência.
    const luck = this.random();
    const unlocked = KINDS.filter((kind) => {
      const { unlockAt, unlockScore } = OBSTACLES[kind];
      return this.elapsed >= unlockAt && score >= unlockScore;
    });
    const fromMilestones = unlocked.filter((kind) => OBSTACLES[kind].unlockScore > 0);
    const debut = fromMilestones.find((kind) => !this.introduced.has(kind));
    if (debut) {
      this.introduced.add(debut);
      return debut;
    }

    const hosts = unlocked.filter((kind) => GEM_HOSTS.includes(kind));
    const others = unlocked.filter((kind) => !GEM_HOSTS.includes(kind));
    const turns = unlocked.length - fromMilestones.length;
    const draw = luck * turns;
    if (draw < hosts.length) return hosts[Math.floor(draw)] ?? 'crate';
    const rest = (draw - hosts.length) / (turns - hosts.length);
    return others[Math.floor(rest * others.length)] ?? 'crate';
  }
}
