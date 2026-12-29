import { describe, expect, it } from 'vitest';
import {
  CUT_POINTS,
  GAIN,
  GEMS,
  JUMP_BUFFER,
  KATANA,
  OBSTACLES,
  PLAYER,
  POINTS_PER_SECOND,
  RESTART_DELAY,
  RESUME_DELAY,
  STEP,
} from '../src/config';
import { Game, type GameEvent } from '../src/core/game';
import { obstacleAltitude, type ObstacleKind } from '../src/core/obstacles';
import { autoplay, seeded } from './helpers';

function run(game: Game, seconds: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) events.push(...game.update(STEP));
  return events;
}

/** Sem pular: a katana corta a primeira caixa e a segunda encerra a partida. */
function lost(best = 0): Game {
  const game = new Game({ best, random: () => 0 });
  game.press();
  run(game, 5);
  expect(game.phase).toBe('gameOver');
  return game;
}

describe('Game', () => {
  it('começa a partida mais à frente, para testar um marco', () => {
    const game = new Game({ headStart: 250 });
    expect(game.score).toBe(0);
    game.press();
    expect(game.score).toBe(2500);
    expect(game.speed).toBeGreaterThan(1000);
  });

  it('cortar a flecha derruba também a arqueira, para a katana salvar de verdade', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    const archer = { kind: 'archer', x: 400 } as const;
    const arrow = { kind: 'arrow', x: 130 } as const;
    game['field'].items = [archer, arrow];
    expect(game.update(STEP)).toContain('slashed');
    expect(game.slash?.obstacles.map(({ kind }) => kind).sort()).toEqual(['archer', 'arrow']);
    expect(game.obstacles.some(({ kind }) => kind === 'archer')).toBe(false);
  });

  it('espera o primeiro comando para começar', () => {
    const game = new Game({ random: () => 0 });
    run(game, 5);
    expect(game.phase).toBe('ready');
    expect(game.score).toBe(0);
    expect(game.press()).toEqual(['started']);
    expect(game.phase).toBe('playing');
  });

  it('soma pontos com o tempo', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    run(game, 1.02);
    expect(game.score).toBe(POINTS_PER_SECOND);
  });

  it('emite o pulo, o pulo duplo e ignora o terceiro comando', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    expect(game.press()).toEqual(['jumped']);
    game.update(STEP);
    expect(game.press()).toEqual(['doubleJumped']);
    game.update(STEP);
    expect(game.press()).toEqual([]);
  });

  it('termina ao bater sem carga e congela o placar', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    const events = run(game, 5);
    expect(events.filter((e) => e === 'died')).toHaveLength(1);
    const score = game.score;
    run(game, 2);
    expect(game.score).toBe(score);
  });

  it('só reinicia depois da espera, com o estado limpo', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    while (game.phase === 'playing') game.update(STEP);
    expect(game.press()).toEqual([]);
    run(game, RESTART_DELAY + STEP);
    expect(game.press()).toEqual(['started']);
    expect(game.score).toBe(0);
    expect(game.obstacles).toHaveLength(0);
    expect(game.player.altitude).toBe(0);
  });

  it('atualiza o recorde só quando ele é superado', () => {
    const first = lost();
    expect(first.isNewBest).toBe(true);
    expect(first.best).toBe(first.score);

    const second = lost(9999);
    expect(second.isNewBest).toBe(false);
    expect(second.best).toBe(9999);
  });

  it('avisa uma única vez ao passar o recorde anterior', () => {
    const game = new Game({ best: 5, random: seeded(1) });
    game.press();
    expect(autoplay(game, 5).filter((e) => e === 'recordBeaten')).toHaveLength(1);
  });

  it('pausa e retoma sem perder a partida', () => {
    const game = new Game({ random: () => 0 });
    game.pause();
    expect(game.phase).toBe('ready');
    game.press();
    run(game, 0.5);
    const score = game.score;
    game.pause();
    run(game, 10);
    expect(game.phase).toBe('paused');
    expect(game.score).toBe(score);
    game.press();
    expect(run(game, RESUME_DELAY + 2 * STEP)).toContain('resumed');
    expect(game.phase).toBe('playing');
  });

  it('conta antes de voltar da pausa, com tudo parado', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    run(game, 1.5);
    const { distance, score } = game;
    const obstacles = [...game.obstacles];
    expect(obstacles).not.toHaveLength(0);
    game.pause();
    expect(game.press()).toEqual([]);
    expect(game.phase).toBe('resuming');
    expect(game.countdown).toBe(RESUME_DELAY);

    expect(run(game, RESUME_DELAY - 2 * STEP)).toEqual([]);
    expect(game.press()).toEqual([]);
    expect(game.phase).toBe('resuming');
    expect({ distance: game.distance, score: game.score }).toEqual({ distance, score });
    expect(game.obstacles).toEqual(obstacles);
    expect(game.player.onGround).toBe(true);
  });

  it('pausar durante a contagem recomeça a contagem', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    game.pause();
    game.press();
    run(game, 1);
    game.pause();
    expect(game.phase).toBe('paused');
    game.press();
    expect(game.countdown).toBe(RESUME_DELAY);
  });

  it('reinicia a partir da pausa, com o estado limpo e o recorde mantido', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    run(game, 1.02);
    game.pause();
    const { best } = game;
    expect(game.restart()).toEqual(['started']);
    expect(game.phase).toBe('playing');
    expect(game.score).toBe(0);
    expect(game.best).toBe(best);
    expect(game.isNewBest).toBe(false);
  });

  it('volta ao início a partir da pausa, sem nada da partida', () => {
    // No meio do caminho até a primeira caixa, que já aparece na tela.
    const game = new Game({ random: () => 0, headStart: 250 });
    game.press();
    run(game, 0.6);
    expect(game.obstacles.length).toBeGreaterThan(0);
    game.pause();
    const { best } = game;
    game.quit();
    expect(game.phase).toBe('ready');
    expect(game.score).toBe(0);
    expect(game.obstacles).toEqual([]);
    expect(game.gems).toEqual([]);
    expect(game.charge).toBe(1);
    expect(game.best).toBe(best);

    expect(game.press()).toEqual(['started']);
    expect(game.score).toBe(2500);
  });

  it('reiniciar e sair só valem na pausa', () => {
    const phases: [string, Game][] = [];
    const ready = new Game({ random: () => 0 });
    const playing = new Game({ random: () => 0 });
    playing.press();
    const resuming = new Game({ random: () => 0 });
    resuming.press();
    resuming.pause();
    resuming.press();
    phases.push(
      ['ready', ready],
      ['playing', playing],
      ['resuming', resuming],
      ['gameOver', lost()],
    );
    for (const [phase, game] of phases) {
      expect(game.restart()).toEqual([]);
      game.quit();
      expect(game.phase).toBe(phase);
    }
  });

  it('avisa quando o pulo guardado sai ao pousar', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    game.press();
    game.press();
    const events: GameEvent[] = [];
    while (!game.player.onGround && game.phase === 'playing' && !events.includes('jumped')) {
      if (game.player.altitude < 20) game.press();
      events.push(...game.update(STEP));
    }
    expect(JUMP_BUFFER).toBeGreaterThan(STEP);
    expect(events).toEqual(['jumped']);
  });

  it.each(Array.from({ length: 20 }, (_, i) => i + 1))(
    'é possível conhecer todos os inimigos e sobreviver 4 minutos sem usar a katana (semente %i)',
    (seed) => {
      // Começa pouco antes do último marco, com os outros já liberados.
      const game = new Game({ random: seeded(seed), headStart: 600 });
      game.press();
      const seen = new Set<string>();
      for (let second = 0; second < 240; second++) {
        expect(autoplay(game, 1)).not.toContain('slashed');
        for (const { kind } of game.obstacles) seen.add(kind);
      }
      expect(game.phase).toBe('playing');
      expect([...seen].sort()).toEqual(Object.keys(OBSTACLES).sort());
    },
  );

  it.each(Array.from({ length: 20 }, (_, i) => i + 1))(
    'é possível buscar as douradas e sobreviver 2 minutos sem usar a katana (semente %i)',
    (seed) => {
      const game = new Game({ random: seeded(seed) });
      game.press();
      const events = autoplay(game, 120, true);
      expect(game.phase).toBe('playing');
      expect(events).toContain('goldCollected');
      expect(events).not.toContain('slashed');
    },
  );

  it('soma as gemas ao placar e zera ao reiniciar', () => {
    const game = new Game({ random: seeded(1) });
    game.press();
    const events = autoplay(game, 30, true);
    const gems = events.filter((e) => e === 'gemCollected').length;
    const gold = events.filter((e) => e === 'goldCollected').length;
    expect(gems).toBeGreaterThan(0);
    expect(gold).toBeGreaterThan(0);
    expect(game.gemCount).toBe(gems + gold);
    const fromTime = game.score - gems * GEMS.kinds.common.points - gold * GEMS.kinds.gold.points;
    expect(Math.abs(fromTime - 30 * POINTS_PER_SECOND)).toBeLessThanOrEqual(1);

    run(game, 10);
    expect(game.phase).toBe('gameOver');
    game.press();
    expect(game.score).toBe(0);
    expect(game.gemCount).toBe(0);
    expect(game.gems).toEqual([]);
  });

  it('uma gema também pode bater o recorde', () => {
    // Sorteio 0: sempre caixa com gema dourada. O tempo sozinho não chega a 30 pontos.
    const game = new Game({ best: 30, random: () => 0 });
    game.press();
    const events: GameEvent[] = [];
    while (!events.includes('goldCollected') && game.phase === 'playing') {
      events.push(...autoplay(game, STEP, true));
    }
    expect(events.slice(-2)).toEqual(['goldCollected', 'recordBeaten']);
    expect(game.best).toBe(game.score);
  });

  it.each([0, 0.5, 0.99])('é possível sobreviver no sorteio extremo %f', (value) => {
    const game = new Game({ random: () => value });
    game.press();
    expect(autoplay(game, 120)).not.toContain('slashed');
    expect(game.phase).toBe('playing');
  });
});

describe('Katana', () => {
  /** Joga sem pular até o evento acontecer. */
  function until(game: Game, event: GameEvent, limit = 30): GameEvent[] {
    const events: GameEvent[] = [];
    for (let i = 0; i < limit / STEP && !events.includes(event); i++) {
      events.push(...game.update(STEP));
    }
    expect(events).toContain(event);
    return events;
  }

  function started(random = () => 0): Game {
    const game = new Game({ random });
    game.press();
    return game;
  }

  it('começa carregada e corta a batida que encerraria a partida', () => {
    const game = started();
    expect(game.charge).toBe(1);
    until(game, 'slashed');
    expect(game.phase).toBe('playing');
    expect(game.slash?.obstacles.map(({ kind }) => kind)).toEqual(['crate']);
    expect(game.obstacles).not.toContain(game.slash?.obstacles[0]);
    expect(game.charge).toBe(0);
  });

  it('não gasta o corte quando Ceci desvia', () => {
    const game = started(seeded(1));
    expect(autoplay(game, 20)).not.toContain('slashed');
    expect(game.charge).toBe(1);
  });

  it('corta também no ar', () => {
    const game = started();
    // Pula tarde demais: sobe já em cima da caixa.
    while (!game.obstacles.some(({ x }) => x < 185)) game.update(STEP);
    game.press();
    until(game, 'slashed', 1);
    expect(game.player.onGround).toBe(false);
    expect(game.phase).toBe('playing');
  });

  it('durante a recarga, a batida encerra a partida', () => {
    const game = started();
    until(game, 'slashed');
    const events = until(game, 'died');
    expect(events).not.toContain('slashed');
    expect(game.charge).toBeLessThan(1);
  });

  it('avisa uma vez ao carregar, depois do tempo de recarga, e corta de novo', () => {
    const game = started(seeded(1));
    until(game, 'slashed');
    const events = autoplay(game, KATANA.freeze + KATANA.recharge - 5 * STEP);
    expect(events).not.toContain('charged');
    expect(game.charge).toBeLessThan(1);
    events.push(...autoplay(game, 10 * STEP));
    expect(events.filter((e) => e === 'charged')).toHaveLength(1);
    expect(game.charge).toBe(1);
    until(game, 'slashed');
    expect(game.phase).toBe('playing');
  });

  it('para tudo por um instante, e o pulo apertado nele vale', () => {
    const game = started();
    until(game, 'slashed');
    const { distance, score } = game;
    expect(game.isFrozen).toBe(true);
    expect(game.press()).toEqual(['jumped']);
    game.update(STEP);
    expect({ distance: game.distance, score: game.score }).toEqual({ distance, score });
    expect(game.player.altitude).toBe(0);

    run(game, KATANA.freeze + STEP);
    expect(game.isFrozen).toBe(false);
    expect(game.distance).toBeGreaterThan(distance);
    expect(game.player.altitude).toBeGreaterThan(0);
  });

  it('o golpe termina sozinho e não impede o pulo', () => {
    const game = started();
    until(game, 'slashed');
    run(game, KATANA.freeze + 2 * STEP);
    expect(game.isSlashing).toBe(true);
    expect(game.press()).toEqual(['jumped']);
    run(game, KATANA.slashDuration);
    expect(game.isSlashing).toBe(false);
  });

  it('a recarga não anda na pausa e volta cheia na partida seguinte', () => {
    const game = started();
    until(game, 'slashed');
    run(game, 0.5);
    const { charge } = game;
    game.pause();
    run(game, 20);
    expect(game.charge).toBe(charge);

    game.press();
    until(game, 'died');
    run(game, RESTART_DELAY + STEP);
    game.press();
    expect(game.charge).toBe(1);
    expect(game.slash).toBeNull();
  });
});

describe('Pontos do corte', () => {
  const KINDS = Object.keys(OBSTACLES) as ObstacleKind[];
  const STILL: readonly ObstacleKind[] = ['crate', 'spikes', 'stack2', 'stack3'];

  /** Partida que acaba de começar, com Ceci em cima destes obstáculos. */
  function touching(...kinds: ObstacleKind[]): Game {
    const game = new Game({ random: () => 0 });
    game.press();
    const body = PLAYER.x + PLAYER.hitbox.offsetX;
    const obstacles = kinds.map((kind) => ({ kind, x: body - OBSTACLES[kind].hitbox.offsetX }));
    game['field'].items = obstacles;
    game.player.altitude = Math.max(...obstacles.map(obstacleAltitude));
    game.player.onGround = game.player.altitude === 0;
    return game;
  }

  it.each(KINDS.filter((kind) => kind !== 'arrow'))('%s soma o valor dele', (kind) => {
    const game = touching(kind);
    const points = STILL.includes(kind) ? CUT_POINTS.obstacle : CUT_POINTS.enemy;
    expect(game.update(STEP)).toContain('slashed');
    expect(game.score).toBe(points);
    expect(game.gains.map((gain) => gain.points)).toEqual([points]);
  });

  it('inimigo vale mais que obstáculo parado', () => {
    expect(CUT_POINTS).toEqual({ obstacle: 20, enemy: 50 });
  });

  it('a flecha e a arqueira contam como um inimigo só', () => {
    const game = new Game({ random: () => 0 });
    game.press();
    game['field'].items = [
      { kind: 'archer', x: 400 },
      { kind: 'arrow', x: 130 },
    ];
    expect(game.update(STEP)).toContain('slashed');
    expect(game.score).toBe(CUT_POINTS.enemy);
    expect(game.gains).toHaveLength(1);
  });

  it('a batida sem carga não soma', () => {
    const game = lost();
    // A katana cortou a primeira caixa, e a segunda encerrou a partida.
    const fromTime = Math.floor(game['elapsed'] * POINTS_PER_SECOND);
    expect(game.score).toBe(fromTime + CUT_POINTS.obstacle);
  });

  it('o corte também pode bater o recorde', () => {
    // O tempo sozinho não chega a 40 pontos antes da primeira caixa.
    const game = new Game({ best: 40, random: () => 0 });
    game.press();
    const events: GameEvent[] = [];
    while (!events.includes('slashed')) events.push(...game.update(STEP));
    expect(events).toEqual(['slashed', 'recordBeaten']);
    expect(game.best).toBe(game.score);
  });

  it('as gemas também mostram quanto valem', () => {
    const game = new Game({ random: seeded(1) });
    game.press();
    const shown = new Set<number>();
    let collected = 0;
    while (shown.size < 2 && game['elapsed'] < 60) {
      const events = autoplay(game, STEP, true);
      collected += events.filter((e) => e === 'gemCollected' || e === 'goldCollected').length;
      for (const { points } of game.gains) shown.add(points);
    }
    expect(collected).toBeGreaterThan(1);
    expect([...shown].sort((a, b) => a - b)).toEqual([
      GEMS.kinds.common.points,
      GEMS.kinds.gold.points,
    ]);
  });

  it('o valor some depois da derrota e não passa para a partida seguinte', () => {
    const game = touching('crate');
    game.update(STEP);
    game['field'].items = [{ kind: 'crate', x: PLAYER.x }];
    while (game.phase === 'playing') game.update(STEP);
    expect(game.gains).toHaveLength(1);
    run(game, GAIN.duration);
    expect(game.gains).toEqual([]);

    const next = touching('crate');
    next.update(STEP);
    next['start']();
    expect(next.gains).toEqual([]);
    expect(next.score).toBe(0);
  });
});
