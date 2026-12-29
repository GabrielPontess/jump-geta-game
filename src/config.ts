/** Todos os números do jogo. Distâncias em pixels do mundo, tempos em segundos. */

/** Endereço que vai na imagem e na mensagem do resultado. */
export const GAME_URL = 'https://gabrielpontess.github.io/jump-geta-game/';

/** API do ranking. Em desenvolvimento, o jogo chama a do computador. */
export const RANKING_URL = 'https://jump-geta-ranking.jump-geta-api.workers.dev';

export const WORLD = {
  width: 800,
  /** Quanto do mundo aparece na tela mais larga, um celular 21:9 deitado. */
  maxWidth: 1400,
  height: 600,
  groundHeight: 48,
  /** Distância depois da borda da tela mais larga em que tudo nasce. Cabe a primeira gema do trio. */
  spawnMargin: 120,
} as const;

/** Cada pixel da arte ocupa 2x2 pixels do mundo. */
export const ART_SCALE = 2;

export const STEP = 1 / 60;

export const PLAYER = {
  x: 120,
  /**
   * Desenho de Ceci, com folga em volta para a katana e a queda.
   * - `offsetX`: põe o quadril no meio da área de colisão.
   * - `footRoom`: espaço vazio abaixo dos pés.
   */
  sprite: { offsetX: -28, height: 128, footRoom: 4 },
  jumpHeight: 150,
  jumpDuration: 0.65,
  /** Quanto o segundo impulso sobe, a partir de onde o jogador está. */
  doubleJumpHeight: 130,
  /** Impulso para cima na animação de derrota. */
  deathImpulse: 600,
  /** Área de colisão, menor que o desenho: ignora o cabelo, a katana e o espaço vazio do sprite. */
  hitbox: { offsetX: 20, offsetY: 0, width: 42, height: 60 },
} as const;

/** Um pulo apertado até este tempo antes de pousar sai assim que Ceci toca o chão. */
export const JUMP_BUFFER = 0.1;

/** Pontos por corte. Inimigo vale mais que obstáculo parado. */
export const CUT_POINTS = { obstacle: 20, enemy: 50 } as const;

/**
 * - `altitude`: altura da base do desenho em relação ao chão.
 * - `ownSpeed`: velocidade do obstáculo em direção ao jogador, somada à do chão.
 * - `unlockAt`: segundo da partida em que o obstáculo passa a ser sorteado.
 * - `unlockScore`: marco de pontos que libera o obstáculo. Ao ser atingido, ele é o próximo sorteado.
 * - `cutPoints`: quanto vale cortar. A flecha vale 0 porque leva a arqueira junto, e as duas contam
 *   como um inimigo só.
 * - `leadTime`: segundos a mais antes dele, para dar tempo de ganhar altura.
 * - `attack`: golpe de perto. `windup` é a distância até Ceci em que ele se prepara, `at` a do
 *   golpe, `length` quanto o golpe dura e `reach` quanto a lâmina avança a área de colisão.
 * - `leap`: salto por cima de quem fica no chão. Começa à distância `at` e percorre `length`.
 * - `fall`: quanto a flecha perde de altura no caminho até Ceci.
 */
export const OBSTACLES = {
  crate: {
    width: 64,
    height: 64,
    altitude: 0,
    ownSpeed: 0,
    unlockAt: 0,
    unlockScore: 0,
    cutPoints: CUT_POINTS.obstacle,
    leadTime: 0,
    hitbox: { offsetX: 4, offsetY: 0, width: 56, height: 60 },
  },
  spikes: {
    width: 90,
    height: 20,
    altitude: 0,
    ownSpeed: 0,
    unlockAt: 0,
    unlockScore: 0,
    cutPoints: CUT_POINTS.obstacle,
    leadTime: 0,
    hitbox: { offsetX: 6, offsetY: 0, width: 78, height: 16 },
  },
  opossum: {
    width: 72,
    height: 56,
    altitude: 0,
    ownSpeed: 160,
    unlockAt: 0,
    unlockScore: 0,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0,
    hitbox: { offsetX: 8, offsetY: 0, width: 50, height: 36 },
  },
  stack2: {
    width: 64,
    height: 128,
    altitude: 0,
    ownSpeed: 0,
    unlockAt: 15,
    unlockScore: 0,
    cutPoints: CUT_POINTS.obstacle,
    leadTime: 0.15,
    hitbox: { offsetX: 4, offsetY: 0, width: 56, height: 124 },
  },
  /** Passa por cima de quem fica no chão. Do pulo, só o duplo escapa por cima dela. */
  eagle: {
    width: 80,
    height: 82,
    altitude: 104,
    ownSpeed: 120,
    unlockAt: 20,
    unlockScore: 0,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0,
    hitbox: { offsetX: 14, offsetY: 6, width: 50, height: 40 },
  },
  /** Mais alta que o pulo simples: só passa com o pulo duplo. */
  stack3: {
    width: 64,
    height: 192,
    altitude: 0,
    ownSpeed: 0,
    unlockAt: 30,
    unlockScore: 0,
    cutPoints: CUT_POINTS.obstacle,
    leadTime: 0.3,
    hitbox: { offsetX: 4, offsetY: 0, width: 56, height: 188 },
  },
  /** Paira rente ao chão, devagar. */
  ghost: {
    width: 70,
    height: 98,
    altitude: 10,
    ownSpeed: 60,
    unlockAt: 0,
    unlockScore: 1500,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0.15,
    hitbox: { offsetX: 12, offsetY: 0, width: 48, height: 84 },
  },
  /** Vem correndo e golpeia perto de Ceci. */
  samurai: {
    width: 168,
    height: 132,
    altitude: 0,
    ownSpeed: 140,
    unlockAt: 0,
    unlockScore: 2500,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0.15,
    hitbox: { offsetX: 64, offsetY: 0, width: 44, height: 84 },
    attack: { windup: 420, at: 170, length: 225, reach: 56 },
  },
  /** Fica parada e atira. O mesmo pulo passa pela flecha e por ela. */
  archer: {
    width: 116,
    height: 116,
    altitude: 0,
    ownSpeed: 0,
    unlockAt: 0,
    unlockScore: 3500,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0.25,
    hitbox: { offsetX: 32, offsetY: 0, width: 32, height: 82 },
    attack: { windup: 900, at: 440, length: 440, reach: 0 },
  },
  /** Nunca é sorteada: sai do arco da arqueira. */
  arrow: {
    width: 88,
    height: 14,
    altitude: 40,
    ownSpeed: 240,
    unlockAt: 0,
    unlockScore: Infinity,
    cutPoints: 0,
    leadTime: 0,
    hitbox: { offsetX: 6, offsetY: 2, width: 70, height: 10 },
    fall: { length: 300, height: 12 },
  },
  /** Espera parado, ergue a katana e varre o chão à frente. */
  ronin: {
    width: 250,
    height: 138,
    altitude: 0,
    ownSpeed: 0,
    unlockAt: 0,
    unlockScore: 4500,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0.15,
    hitbox: { offsetX: 180, offsetY: 0, width: 46, height: 96 },
    attack: { windup: 650, at: 230, length: 230, reach: 90 },
  },
  /** Samurai da Lua: vem correndo e salta. Quem fica no chão passa por baixo. */
  moonSamurai: {
    width: 168,
    height: 164,
    altitude: 0,
    ownSpeed: 150,
    unlockAt: 0,
    unlockScore: 5500,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0,
    hitbox: { offsetX: 56, offsetY: 14, width: 40, height: 80 },
    leap: { at: 520, length: 980, height: 120 },
  },
  /** O mais rápido: vem em disparada e dá o bote. */
  werewolf: {
    width: 142,
    height: 108,
    altitude: 0,
    ownSpeed: 220,
    unlockAt: 0,
    unlockScore: 6500,
    cutPoints: CUT_POINTS.enemy,
    leadTime: 0.15,
    hitbox: { offsetX: 14, offsetY: 0, width: 88, height: 56 },
    attack: { windup: 420, at: 220, length: 340, reach: 0 },
  },
} as const;

export const GEMS = {
  width: 30,
  height: 26,
  hitbox: { offsetX: 0, offsetY: 0, width: 30, height: 26 },
  /** Obstáculos que podem ter gemas em cima. */
  over: ['crate', 'spikes'],
  /** Chance de um desses obstáculos ter gemas. */
  chance: 0.5,
  /** Quando há gemas, chance de ser a dourada em vez do trio. */
  goldChance: 0.3,
  /** Segundos entre as gemas do trio e altura da base de cada uma: seguem o arco do pulo. */
  trio: { spacing: 0.12, altitudes: [130, 150, 130] },
  /** Fora do alcance do pulo simples e baixa o bastante para o pulo duplo perfeito não passar por cima. */
  goldAltitude: 265,
  kinds: { common: { points: 5 }, gold: { points: 25 } },
} as const;

export const DIFFICULTY = {
  initialSpeed: 480,
  maxSpeed: 1100,
  /** Ritmo da subida: neste tempo, a velocidade percorre 63% do caminho até o limite. */
  rampTime: 40,
  /** Segundos até o primeiro obstáculo chegar ao jogador. O gambá corre e chega um pouco antes. */
  firstArrival: 2.67,
  /** Folga para reagir entre pousar e pular de novo. */
  reactionTime: 0.35,
  /** Tempo extra máximo, sorteado, entre dois obstáculos. */
  maxExtraTime: 0.9,
} as const;

/** Com a katana carregada, a batida que encerraria a partida vira um corte. */
export const KATANA = {
  /** Segundos até a katana poder cortar de novo. */
  recharge: 10,
  /** Tempo em que tudo para no instante do corte, para o golpe ter peso. */
  freeze: 0.06,
  /** Duração do golpe, depois da parada. */
  slashDuration: 0.3,
} as const;

export const POINTS_PER_SECOND = 10;

/**
 * Valor que sobe na tela a cada ganho de pontos.
 * - `rise`: velocidade da subida.
 * - `spacing`: distância mínima entre dois valores. Cabe o texto no maior tamanho.
 */
export const GAIN = { duration: 0.8, rise: 110, spacing: 32 } as const;

/** Espera antes de aceitar o reinício, para um toque atrasado não pular a tela final. */
export const RESTART_DELAY = 0.5;

/** Contagem antes de voltar da pausa. */
export const RESUME_DELAY = 3;
