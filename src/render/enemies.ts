import {
  distanceToPlayer,
  leapProgress,
  SPECS,
  type Obstacle,
  type ObstacleKind,
} from '../core/obstacles';

/**
 * Quadros da folha de cada inimigo, na ordem: os que se repetem enquanto ele se aproxima, os do
 * preparo e os do golpe. No Samurai da Lua, o preparo é a subida do salto e o golpe é a descida.
 */
interface EnemySheet {
  readonly loop: number;
  /** Segundos por quadro da parte que se repete. */
  readonly frameTime: number;
  readonly windup: number;
  readonly blow: number;
}

export const ENEMIES = {
  samurai: { loop: 8, frameTime: 0.07, windup: 4, blow: 3 },
  archer: { loop: 6, frameTime: 0.13, windup: 6, blow: 2 },
  ronin: { loop: 8, frameTime: 0.1, windup: 4, blow: 2 },
  moonSamurai: { loop: 8, frameTime: 0.06, windup: 3, blow: 3 },
  werewolf: { loop: 8, frameTime: 0.05, windup: 3, blow: 4 },
} as const satisfies Partial<Record<ObstacleKind, EnemySheet>>;

export type EnemyKind = keyof typeof ENEMIES;

export function isEnemy(kind: ObstacleKind): kind is EnemyKind {
  return kind in ENEMIES;
}

export function frameCount({ loop, windup, blow }: EnemySheet): number {
  return loop + windup + blow;
}

/** Escolhe um entre `count` quadros, do primeiro ao último, conforme `progress` vai de 0 a 1. */
function pick(count: number, progress: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor(progress * count)));
}

/**
 * Quadro do inimigo. O golpe segue a distância até Ceci, e não o relógio, para a lâmina aparecer
 * no mesmo instante em que a área de colisão cresce. `isCut` mostra só o corpo, sem o rastro.
 */
export function enemyFrame(
  kind: EnemyKind,
  obstacle: Obstacle,
  time: number,
  isCut = false,
): number {
  const { loop, frameTime, windup, blow } = ENEMIES[kind];
  const { attack } = SPECS[kind];
  const progress = leapProgress(obstacle);
  const distance = distanceToPlayer(obstacle);
  if (attack && distance <= attack.at) {
    if (isCut) return loop + windup - 1;
    return loop + windup + pick(blow, (attack.at - distance) / attack.length);
  }
  if (attack && distance <= attack.windup) {
    return loop + pick(windup, (attack.windup - distance) / (attack.windup - attack.at));
  }
  if (progress > 0) {
    const frame = loop + pick(windup + blow, progress);
    return isCut ? Math.min(frame, loop + windup - 1) : frame;
  }
  return Math.floor(time / frameTime) % loop;
}
