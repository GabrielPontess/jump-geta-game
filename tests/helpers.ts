import { OBSTACLES, PLAYER, STEP } from '../src/config';
import type { Game, GameEvent } from '../src/core/game';
import type { Obstacle } from '../src/core/obstacles';

/** Gerador previsível (mulberry32), para cada teste repetir sempre a mesma partida. */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Tempo entre o segundo impulso e o ponto mais alto do pulo duplo. */
const RISE = 0.3;

/** Meio da área de colisão, já com o alcance do golpe. */
function middleOf({ kind, x }: Obstacle): number {
  const spec = OBSTACLES[kind];
  const reach = 'attack' in spec ? spec.attack.reach : 0;
  return x + spec.hitbox.offsetX + (spec.hitbox.width - reach) / 2;
}

/**
 * Jogador automático: calcula o pulo para o ponto mais alto cair sobre o meio do obstáculo.
 * Usa o pulo duplo nas pilhas e, com `chaseGold`, também para pegar as gemas douradas.
 */
export function autoplay(game: Game, seconds: number, chaseGold = false): GameEvent[] {
  const events: GameEvent[] = [];
  const center = PLAYER.x + PLAYER.hitbox.offsetX + PLAYER.hitbox.width / 2;

  for (let i = 0; i < Math.round(seconds / STEP) && game.phase === 'playing'; i++) {
    // A águia e o Samurai da Lua passam por cima de quem está no chão, então não pedem pulo.
    const next = game.obstacles.find(
      (o) => !['eagle', 'moonSamurai', 'arrow'].includes(o.kind) && middleOf(o) > center,
    );
    if (next) {
      const { width, ownSpeed, hitbox } = OBSTACLES[next.kind];
      const middle = middleOf(next);
      // Com a arqueira, o mesmo pulo passa antes pela flecha.
      const early = next.kind === 'archer' ? 0.09 : 0;
      const arrival = (middle - center) / (game.speed + ownSpeed) - early;
      const underGold = game.gems.some((g) => g.kind === 'gold' && Math.abs(g.x - middle) < width);
      const tall = hitbox.height > 100 || (chaseGold && underGold);
      const firstPress = tall ? 2 * RISE : PLAYER.jumpDuration / 2;
      const shouldPress = game.player.onGround ? arrival <= firstPress : tall && arrival <= RISE;
      if (shouldPress) events.push(...game.press());
    }
    events.push(...game.update(STEP));
  }
  return events;
}
