import { describe, expect, it } from 'vitest';
import { DIFFICULTY, GEMS, OBSTACLES, PLAYER, STEP, WORLD } from '../src/config';
import { minGap, speedAt } from '../src/core/difficulty';
import { overlaps } from '../src/core/collision';
import {
  moveObstacles,
  ObstacleField,
  obstacleHitbox,
  type Obstacle,
  type ObstacleKind,
} from '../src/core/obstacles';
import { Player } from '../src/core/player';
import { seeded } from './helpers';

describe('dificuldade', () => {
  it('começa na velocidade inicial e nunca passa do limite', () => {
    expect(speedAt(0)).toBe(DIFFICULTY.initialSpeed);
    expect(speedAt(10_000)).toBeLessThanOrEqual(DIFFICULTY.maxSpeed);
  });

  it('cresce a cada segundo nos primeiros 3 minutos', () => {
    for (let second = 1; second <= 180; second++) {
      expect(speedAt(second)).toBeGreaterThan(speedAt(second - 1));
    }
  });

  it('já dá para notar a diferença em 10 segundos', () => {
    expect(speedAt(10) / speedAt(0)).toBeGreaterThan(1.25);
  });

  it('sempre deixa tempo de pousar entre dois obstáculos', () => {
    for (let elapsed = 0; elapsed <= 120; elapsed++) {
      const speed = speedAt(elapsed);
      expect(minGap(speed) / speed).toBeGreaterThan(PLAYER.jumpDuration);
    }
  });
});

const SPEEDS = [DIFFICULTY.initialSpeed, 800, DIFFICULTY.maxSpeed];

/** Tempo entre o fim de um obstáculo e o começo do próximo passarem pelo jogador. */
function measureArrivals(field: ObstacleField, speed: number, seconds: number) {
  const arrivals: { kind: ObstacleKind; wait: number }[] = [];
  let lastCleared: number | undefined;

  for (let time = 0; time < seconds; time += STEP) {
    const before = field.items;
    field.update(STEP, speed, 10_000);
    for (const { kind, x } of before) {
      // A flecha faz parte da arqueira. Os dois passam em um pulo só, conferido à parte.
      if (kind === 'arrow') continue;
      const { width, ownSpeed } = OBSTACLES[kind];
      const after = x - (speed + ownSpeed) * STEP;
      if (x > PLAYER.x && after <= PLAYER.x && lastCleared !== undefined) {
        arrivals.push({ kind, wait: time - lastCleared });
      }
      if (x + width > PLAYER.x && after + width <= PLAYER.x) lastCleared = time;
    }
  }
  return arrivals;
}

/** Encontra um obstáculo apertando nos momentos dados, em segundos. */
function face(kind: ObstacleKind, speed: number, presses: number[]): 'hit' | 'over' | 'under' {
  const player = new Player();
  const pending = [...presses];
  let result: 'over' | 'under' = 'under';
  let items: readonly Obstacle[] = [{ kind, x: WORLD.width }];
  for (let time = 0; items.length > 0; time += STEP) {
    if (pending[0] !== undefined && time >= pending[0]) {
      player.jump();
      pending.shift();
    }
    player.update(STEP);
    items = moveObstacles(items, STEP, speed);
    for (const area of items.map(obstacleHitbox)) {
      if (overlaps(player.hitbox, area)) return 'hit';
      // Na mesma coluna do obstáculo, com os pés acima dele.
      const sameColumn = overlaps({ ...player.hitbox, y: 0 }, { ...area, y: 0 });
      if (sameColumn && player.altitude >= area.y + area.height) result = 'over';
    }
  }
  return result;
}

const MOMENTS = Array.from({ length: 120 }, (_, i) => i * STEP);
const doubleJumps = (kind: ObstacleKind, speed: number) =>
  MOMENTS.map((first) => face(kind, speed, [first, first + 0.3]));

describe('pilha de 3', () => {
  it.each(SPEEDS)(
    'a %i px/s, não passa com nenhum pulo simples, mas passa com o duplo',
    (speed) => {
      expect(MOMENTS.filter((first) => face('stack3', speed, [first]) !== 'hit')).toEqual([]);
      expect(doubleJumps('stack3', speed)).toContain('over');
    },
  );
});

describe('águia', () => {
  it.each(SPEEDS)('a %i px/s, passa por cima de quem fica no chão', (speed) => {
    expect(face('eagle', speed, [])).toBe('under');
  });

  it.each(SPEEDS)('a %i px/s, acerta o pulo simples, e só o duplo passa por cima', (speed) => {
    const simple = MOMENTS.map((first) => face('eagle', speed, [first]));
    expect(simple).not.toContain('over');
    // Pular é perigoso por pelo menos meio segundo.
    expect(simple.filter((result) => result === 'hit').length * STEP).toBeGreaterThan(0.5);
    expect(doubleJumps('eagle', speed)).toContain('over');
  });
});

/** Velocidades possíveis para quem já chegou ao marco. A API do ranking aceita até 13 pontos/s. */
const speedsAfter = (kind: ObstacleKind) => [
  speedAt(OBSTACLES[kind].unlockScore / 13),
  DIFFICULTY.maxSpeed,
];
/** Segundos em que dá para apertar e passar por cima com um pulo simples. */
const simpleWindow = (kind: ObstacleKind, speed: number) =>
  MOMENTS.filter((first) => face(kind, speed, [first]) === 'over').length * STEP;

describe.each(['ghost', 'samurai', 'archer', 'ronin', 'werewolf'] as const)('%s', (kind) => {
  it('acerta quem fica no chão', () => {
    for (const speed of speedsAfter(kind)) expect(face(kind, speed, [])).toBe('hit');
  });

  it('passa com o pulo simples, sem pedir mais precisão que a pilha de 2', () => {
    for (const speed of speedsAfter(kind)) {
      expect(simpleWindow(kind, speed)).toBeGreaterThanOrEqual(simpleWindow('stack2', speed));
    }
  });
});

describe('arqueira', () => {
  it('atira uma flecha só, que chega antes dele', () => {
    for (const speed of speedsAfter('archer')) {
      let items: readonly Obstacle[] = [{ kind: 'archer', x: WORLD.maxWidth }];
      const arrivals = new Map<ObstacleKind, number>();
      let shots = 0;
      for (let time = 0; items.length > 0; time += STEP) {
        const flying = items.filter(({ kind }) => kind === 'arrow').length;
        items = moveObstacles(items, STEP, speed);
        if (items.filter(({ kind }) => kind === 'arrow').length > flying) shots++;
        for (const item of items) {
          const reached = obstacleHitbox(item).x <= new Player().hitbox.x + PLAYER.hitbox.width;
          if (reached && !arrivals.has(item.kind)) arrivals.set(item.kind, time);
        }
      }
      expect(shots).toBe(1);
      const lead = (arrivals.get('archer') ?? 0) - (arrivals.get('arrow') ?? 0);
      expect(lead).toBeGreaterThan(0.1);
      // A flecha não pode roubar o tempo de quem ainda pousa do obstáculo anterior.
      expect(lead).toBeLessThanOrEqual(OBSTACLES.archer.leadTime);
    }
  });

  it('a flecha nunca é sorteada sozinha', () => {
    const field = new ObstacleField(seeded(5));
    for (let time = 0; time < 600; time += STEP) {
      expect(field.update(STEP, 1100, 10_000)?.kind).not.toBe('arrow');
    }
  });
});

describe('ataque de perto', () => {
  it.each(['samurai', 'ronin'] as const)('a lâmina de %s só alcança na hora do golpe', (kind) => {
    const { attack, hitbox } = OBSTACLES[kind];
    const front = PLAYER.x + PLAYER.hitbox.offsetX + PLAYER.hitbox.width;
    const areaAt = (distance: number) =>
      obstacleHitbox({ kind, x: front + distance - hitbox.offsetX });
    expect(areaAt(attack.at + 1).width).toBe(hitbox.width);
    expect(areaAt(attack.at).width).toBe(hitbox.width + attack.reach);
    // Só o alcance cresce. As costas do inimigo ficam no lugar.
    const back = (distance: number) => areaAt(distance).x + areaAt(distance).width - distance;
    expect(back(attack.at)).toBeCloseTo(back(attack.at + 1));
  });
});

describe('Samurai da Lua', () => {
  it('corre no chão e salta por cima de quem não pula', () => {
    expect(obstacleHitbox({ kind: 'moonSamurai', x: WORLD.maxWidth }).y).toBeLessThan(20);
    for (const speed of speedsAfter('moonSamurai'))
      expect(face('moonSamurai', speed, [])).toBe('under');
  });

  it('acerta quem pula na hora errada', () => {
    for (const speed of speedsAfter('moonSamurai')) {
      const simple = MOMENTS.map((first) => face('moonSamurai', speed, [first]));
      expect(simple.filter((result) => result === 'hit').length * STEP).toBeGreaterThan(0.3);
    }
  });
});

/** Roda até o primeiro obstáculo entrar. */
function untilFirst(field: ObstacleField): void {
  while (field.items.length === 0) field.update(STEP, 600);
}

describe('ObstacleField', () => {
  it.each([
    [0, 'crate', DIFFICULTY.firstArrival],
    [0.5, 'spikes', DIFFICULTY.firstArrival],
    [0.99, 'opossum', 2],
  ])('com o sorteio %f (%s), o primeiro obstáculo dá tempo de se preparar', (value, _, least) => {
    const field = new ObstacleField(() => value);
    let time = 0;
    for (; (field.items[0]?.x ?? Infinity) > PLAYER.x; time += STEP) {
      field.update(STEP, DIFFICULTY.initialSpeed);
    }
    expect(time).toBeGreaterThanOrEqual(least - 2 * STEP);
    expect(time).toBeLessThanOrEqual(DIFFICULTY.firstArrival + 2 * STEP);
  });

  it('nada nasce à vista, nem na tela mais larga', () => {
    const field = new ObstacleField(seeded(1));
    const seen = new Set<unknown>();
    for (let time = 0; time < 60; time += STEP) {
      const spawned = field.update(STEP, speedAt(time));
      if (!spawned) continue;
      seen.add(spawned.kind);
      expect(spawned.x).toBeGreaterThanOrEqual(WORLD.maxWidth);
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it('cria o primeiro obstáculo fora da tela, à direita', () => {
    const field = new ObstacleField(() => 0);
    untilFirst(field);
    expect(field.items).toHaveLength(1);
    expect(field.items[0]?.x).toBeGreaterThanOrEqual(WORLD.maxWidth);
  });

  it('move os obstáculos para a esquerda', () => {
    const field = new ObstacleField(() => 0);
    untilFirst(field);
    const before = field.items[0]?.x ?? NaN;
    field.update(0.1, 600);
    expect(field.items[0]?.x).toBeCloseTo(before - 60);
  });

  it.each([
    [0, 'crate'],
    [0.5, 'spikes'],
    [0.99, 'opossum'],
  ])('o sorteio %f cria o obstáculo %s', (value, kind) => {
    const field = new ObstacleField(() => value);
    untilFirst(field);
    expect(field.items[0]?.kind).toBe(kind);
  });

  it('o gambá corre em direção ao jogador, mais rápido que o chão', () => {
    const field = new ObstacleField(() => 0.99);
    untilFirst(field);
    const before = field.items[0]?.x ?? NaN;
    field.update(0.1, 600);
    expect(before - (field.items[0]?.x ?? NaN)).toBeGreaterThan(60 + 10);
  });

  it.each(SPEEDS)('a %i px/s, há tempo para pular qualquer sequência', (speed) => {
    // Passa por todos os tipos, sempre com a folga mínima.
    const total = Object.keys(OBSTACLES).filter((kind) => kind !== 'arrow').length;
    let calls = 0;
    const field = new ObstacleField(() => (calls++ % 2 === 0 ? ((calls * 7) % 48) / 48 : 0));
    const arrivals = measureArrivals(field, speed, 120);
    for (const { kind, wait } of arrivals) {
      const needed = minGap(speed) / speed + OBSTACLES[kind].leadTime;
      expect(wait).toBeGreaterThanOrEqual(needed - 2 * STEP);
    }
    expect(new Set(arrivals.map(({ kind }) => kind)).size).toBe(total);
  });

  it.each([1, 2, 3])('as pilhas e a águia só entram depois da hora (semente %i)', (seed) => {
    const field = new ObstacleField(seeded(seed));
    const firstSeen = new Map<string, number>();
    for (let time = 0; time < 90; time += STEP) {
      field.update(STEP, 600);
      for (const { kind } of field.items) if (!firstSeen.has(kind)) firstSeen.set(kind, time);
    }
    expect(firstSeen.get('stack2')).toBeGreaterThanOrEqual(OBSTACLES.stack2.unlockAt);
    expect(firstSeen.get('eagle')).toBeGreaterThanOrEqual(OBSTACLES.eagle.unlockAt);
    expect(firstSeen.get('stack3')).toBeGreaterThanOrEqual(OBSTACLES.stack3.unlockAt);
  });

  /** Tipos na ordem em que entram, com os pontos parados em `score`. */
  function kindsAt(field: ObstacleField, score: number, seconds: number): ObstacleKind[] {
    const kinds: ObstacleKind[] = [];
    for (let time = 0; time < seconds; time += STEP) {
      const spawned = field.update(STEP, 600, score);
      if (spawned) kinds.push(spawned.kind);
    }
    return kinds;
  }

  const MILESTONES = [
    ['ghost', 1500],
    ['samurai', 2500],
    ['archer', 3500],
    ['ronin', 4500],
    ['moonSamurai', 5500],
    ['werewolf', 6500],
  ] as const;

  it.each(MILESTONES)('%s só entra a partir de %i pontos', (kind, points) => {
    expect(OBSTACLES[kind].unlockScore).toBe(points);
    expect(kindsAt(new ObstacleField(seeded(1)), points - 1, 200)).not.toContain(kind);
  });

  it.each(MILESTONES)('%s estreia assim que o marco de %i pontos é atingido', (kind, points) => {
    const field = new ObstacleField(seeded(2));
    kindsAt(field, points - 1, 60);
    // O próximo já estava sorteado. O inimigo novo vem logo depois.
    expect(kindsAt(field, points, 10)[1]).toBe(kind);
  });

  it('antes do primeiro marco, o sorteio é igual ao de sempre', () => {
    const field = new ObstacleField(() => 0.99);
    expect(new Set(kindsAt(field, 1499, 10))).toEqual(new Set(['opossum']));
  });

  it('caixas e espinhos mantêm a chance no sorteio, para as gemas não rarearem', () => {
    const share = (score: number) => {
      const field = new ObstacleField(seeded(3));
      kindsAt(field, score, 60);
      const kinds = kindsAt(field, score, 6000);
      return kinds.filter((kind) => GEMS.over.some((host) => host === kind)).length / kinds.length;
    };
    expect(share(0)).toBeCloseTo(1 / 3, 1);
    expect(share(10_000)).toBeCloseTo(1 / 3, 1);
  });

  it('os inimigos liberados continuam aparecendo depois da estreia', () => {
    const kinds = kindsAt(new ObstacleField(seeded(4)), 10_000, 600);
    for (const [kind] of MILESTONES) {
      expect(kinds.filter((seen) => seen === kind).length).toBeGreaterThan(5);
    }
  });

  it('respeita a distância mínima e descarta o que saiu da tela', () => {
    const field = new ObstacleField(() => 0);
    let sawTwo = false;
    for (let i = 0; i < 60 * 20; i++) {
      field.update(STEP, 600);
      const [first, second] = field.items;
      if (first && second) {
        sawTwo = true;
        const gap = second.x - (first.x + OBSTACLES[first.kind].width);
        expect(gap).toBeGreaterThanOrEqual(minGap(600) - 1e-6);
      }
      for (const { kind, x } of field.items) expect(x + OBSTACLES[kind].width).toBeGreaterThan(0);
    }
    expect(sawTwo).toBe(true);
  });
});
