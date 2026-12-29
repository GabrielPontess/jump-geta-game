import {
  ART_SCALE,
  DIFFICULTY,
  GAIN,
  GAME_URL,
  KATANA,
  OBSTACLES,
  PLAYER,
  STEP,
  WORLD,
} from '../config';
import type { Game } from '../core/game';
import { obstacleAltitude, SPAWN_X, type Obstacle } from '../core/obstacles';
import type { GemKind } from '../core/gems';
import type { Images } from '../engine/assets';
import { isTouchDevice } from '../engine/device';
import type { GuideIcon, Message, Texts } from '../texts';
import { ENEMIES, enemyFrame, frameCount, isEnemy, type EnemyKind } from './enemies';
import { Sprite } from './sprite';
import { drawText, wrapText } from './text';

// Medidas da cena, em pixels de arte.
const SCENE_HEIGHT = WORLD.height / ART_SCALE;
const GROUND_Y = SCENE_HEIGHT - WORLD.groundHeight / ART_SCALE;
const RUINS_Y = 60;
/** O torii e a árvore se revezam na beira do caminho. */
const LANDMARKS = { spacing: 1040, toriiAt: 214, treeAt: 734 } as const;

/** Velocidade de cada camada em relação ao chão. As mais distantes andam menos. */
const PARALLAX = { ruins: 0.05, graveyard: 0.2, petals: 0.5 } as const;

/** Pétalas ao vento. As velocidades são em pixels de arte por segundo. */
const PETALS = { count: 28, wind: 14, fall: 9, colors: ['#f4b4c8', '#d8809c', '#fbe0e8'] } as const;

/**
 * Alturas da tela de início, em pixels do mundo. O texto fica entre a logo e os botões, que o CSS
 * põe a 60% da tela.
 */
const START = { logoTop: 24, textY: 332 } as const;

/** Ampliação da imagem do resultado: 1600x1200. */
const RESULT_ZOOM = 2;

/**
 * Altura do jogo, em pixels de CSS, em que o texto tem o tamanho normal. Abaixo dela, ele
 * aumenta em relação à cena para continuar legível.
 */
const FULL_TEXT_HEIGHT = 450;
const MAX_TEXT_SCALE = 1.6;

/**
 * Maior ampliação da arte no canvas. Daí em diante, o navegador estica a imagem pronta: em tela
 * 4K, desenhar tudo no tamanho real derruba a fluidez.
 */
const MAX_ZOOM = 3;

const RUN_FRAME = 0.04;
/** Uma volta completa dura um pulo simples. */
const JUMP_FRAME = PLAYER.jumpDuration / 6;
const FALL_FRAMES = 6;
/** No ritmo da queda: Ceci bate no chão no quadro da poeira. */
const FALL_FRAME = 0.14;

/** O primeiro quadro, com a katana erguida, aparece enquanto tudo está parado. */
const SLASH_FRAMES = { ground: 5, air: 3 } as const;
/**
 * Metades do obstáculo cortado, em pixels de arte por segundo. A de cima salta para a frente
 * e a de baixo cai.
 */
const HALVES = { push: 130, rise: 150, drop: 40, gravity: 700 } as const;
/** Quanto o corte desce, na vertical, a cada pixel para a frente. */
const CUT_SLOPE = 0.5;

/** Quadros do ícone da katana. */
const ICON = { empty: 0, full: 1, glow: 2 } as const;
/** Ao carregar, o ícone pisca por este tempo. */
const GLOW = { duration: 0.6, blink: 0.1 } as const;

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador não oferece Canvas 2D.');
  return ctx;
}

/** Resto da divisão, sempre positivo. */
function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/** Tira a sobra transparente em volta do desenho. */
function trim({ canvas }: CanvasRenderingContext2D): HTMLCanvasElement {
  const { width, height } = canvas;
  const { data } = context2d(canvas).getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  const trimmed = document.createElement('canvas');
  trimmed.width = right - left;
  trimmed.height = bottom - top;
  context2d(trimmed).drawImage(canvas, -left, -top);
  return trimmed;
}

/** Converte uma medida do mundo em pixels de arte, sempre inteiros. */
function toArt(value: number): number {
  return Math.round(value / ART_SCALE);
}

/**
 * Desenha o estado do jogo. Só lê, nunca altera.
 *
 * A cena é montada no tamanho original da arte e ampliada de uma vez, então todos os
 * pixels ficam do mesmo tamanho. O texto vai por cima, na resolução da tela.
 */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly scene: CanvasRenderingContext2D;
  /** Jeitos de correr: braços para trás e mãos no cabo da katana guardada. */
  private readonly runs: readonly [Sprite, Sprite];
  private readonly jump: Sprite;
  private readonly fall: Sprite;
  private readonly slash: Sprite;
  private readonly slashAir: Sprite;
  private readonly katana: Sprite;
  /** Rascunho para partir o obstáculo cortado. */
  private readonly whole: CanvasRenderingContext2D;
  private readonly opossum: Sprite;
  private readonly eagle: Sprite;
  private readonly ghost: Sprite;
  private readonly enemies: Record<EnemyKind, Sprite>;
  private readonly gems: Record<GemKind, Sprite>;
  private textScale = 1;
  /** Quando o pulo atual começou, no relógio das animações. */
  private jumpedAt: number | undefined;
  private runStyle: 0 | 1 = 0;
  private wasRunning = true;
  /** Quando a katana terminou de carregar, no relógio das animações. */
  private chargedAt: number | undefined;
  private wasCharged = true;
  /** Quanto do mundo aparece na largura da tela. */
  private viewWidth: number = WORLD.width;
  /** Margem esquerda do placar. */
  private hudLeft = 16;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly images: Images,
    /** Textos no idioma escolhido. */
    public texts: Texts,
  ) {
    this.ctx = context2d(canvas);
    const sceneCanvas = document.createElement('canvas');
    sceneCanvas.height = SCENE_HEIGHT;
    this.scene = context2d(sceneCanvas);

    this.runs = [
      new Sprite(images.run, 12, RUN_FRAME),
      new Sprite(images.runKatana, 12, RUN_FRAME),
    ];
    this.jump = new Sprite(images.jump, 6, JUMP_FRAME);
    this.fall = new Sprite(images.fall, FALL_FRAMES, FALL_FRAME);
    this.slash = new Sprite(images.slash, SLASH_FRAMES.ground, 1);
    this.slashAir = new Sprite(images.slashAir, SLASH_FRAMES.air, 1);
    this.katana = new Sprite(images.katana, 3, 1);
    this.whole = context2d(document.createElement('canvas'));
    this.opossum = new Sprite(images.opossum, 6, 0.08);
    this.eagle = new Sprite(images.eagle, 4, 0.1);
    this.ghost = new Sprite(images.ghost, 4, 0.12);
    const enemy = (kind: EnemyKind) => new Sprite(images[kind], frameCount(ENEMIES[kind]), 1);
    this.enemies = {
      samurai: enemy('samurai'),
      archer: enemy('archer'),
      ronin: enemy('ronin'),
      moonSamurai: enemy('moonSamurai'),
      werewolf: enemy('werewolf'),
    };
    this.gems = {
      common: new Sprite(images.gem, 5, 0.1),
      gold: new Sprite(images.gemGold, 5, 0.1),
    };

    new ResizeObserver(() => {
      this.resize();
    }).observe(canvas);
    this.resize();
  }

  /**
   * `time` é o relógio das animações, em segundos. `lag` é há quanto tempo, antes do último
   * passo da simulação, este quadro acontece.
   */
  draw(game: Game, time: number, lag: number): void {
    const sceneLag = game.phase === 'playing' && !game.isFrozen ? lag : 0;
    this.drawScene(game, time, sceneLag);
    // Os ícones fazem parte da cena para ter os pixels do mesmo tamanho.
    if (game.phase !== 'ready') this.drawCharge(game, time);
    if (game.gemCount > 0) {
      this.gems.common.drawFrame(
        this.scene,
        0,
        toArt(this.hudLeft),
        toArt(this.scoreLayout().gemsTop),
      );
    }
    this.ctx.drawImage(this.scene.canvas, 0, 0, this.viewWidth, WORLD.height);
    this.drawGains(game, sceneLag);
    this.drawScore(game);
    this.drawMessage(game);
  }

  /** Imagem para compartilhar, com a cena atual ao fundo. */
  drawResult(game: Game, time: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WORLD.width * RESULT_ZOOM;
    canvas.height = WORLD.height * RESULT_ZOOM;
    const ctx = context2d(canvas);
    ctx.scale(RESULT_ZOOM, RESULT_ZOOM);
    ctx.imageSmoothingEnabled = false;

    this.drawScene(game, time);
    // Em tela larga, a imagem fica com o começo da cena, onde Ceci está.
    ctx.drawImage(this.scene.canvas, 0, 0, this.viewWidth, WORLD.height);
    shade(ctx, WORLD.width);

    const center = WORLD.width / 2;
    this.drawLogo(ctx, center, 16);
    drawText(ctx, this.texts.points(game.score), center, 356, 48, 'center');
    if (game.gemCount > 0) this.drawResultGems(ctx, this.texts.gems(game.gemCount), center, 412);
    if (game.isNewBest) drawText(ctx, this.texts.newBest, center, 464, 20, 'center');
    drawText(ctx, GAME_URL.replace(/^https:\/\/|\/$/g, ''), center, 575, 14, 'center');
    return canvas;
  }

  /** Desenho parado para o "Como jogar", no tamanho original da arte. */
  portrait(icon: GuideIcon): HTMLCanvasElement {
    const ctx = context2d(document.createElement('canvas'));
    const { canvas } = ctx;
    if (icon === 'katana' || icon === 'common' || icon === 'gold') {
      const sprite = icon === 'katana' ? this.katana : this.gems[icon];
      canvas.width = sprite.width;
      canvas.height = sprite.height;
      sprite.drawFrame(ctx, icon === 'katana' ? ICON.full : 0, 0, 0);
    } else {
      canvas.width = toArt(OBSTACLES[icon].width);
      canvas.height = toArt(OBSTACLES[icon].height);
      // Longe de Ceci, os inimigos ainda não preparam o golpe.
      this.drawObstacle(ctx, { kind: icon, x: SPAWN_X }, 0, 0, 0);
    }
    return trim(ctx);
  }

  /** Logo centralizada em `centerX`, com os pixels do mesmo tamanho dos da cena. */
  private drawLogo(ctx: CanvasRenderingContext2D, centerX: number, top: number): void {
    const { logo } = this.images;
    const width = logo.naturalWidth * ART_SCALE;
    const left = ART_SCALE * toArt(centerX - width / 2);
    ctx.drawImage(logo, left, top, width, logo.naturalHeight * ART_SCALE);
  }

  /** Ícone e quantidade de gemas, centralizados juntos em `centerX`. */
  private drawResultGems(
    ctx: CanvasRenderingContext2D,
    label: string,
    centerX: number,
    y: number,
  ): void {
    const gem = this.gems.common;
    const iconSpace = gem.width * ART_SCALE + 14;
    drawText(ctx, label, centerX + iconSpace / 2, y, 20, 'center');
    const left = centerX - (ctx.measureText(label).width + iconSpace) / 2;
    ctx.save();
    ctx.translate(left, y - 24);
    ctx.scale(ART_SCALE, ART_SCALE);
    gem.drawFrame(ctx, 0, 0, 0);
    ctx.restore();
  }

  private drawScene(game: Game, time: number, lag = 0): void {
    this.drawScenery(Math.max(0, game.distance - game.speed * lag), time);
    this.drawObstacles(game, time, lag);
    this.drawHalves(game, lag);
    this.drawGems(game, time, lag);
    this.drawPlayer(game, time, lag);
  }

  /**
   * Ajusta a cena ao formato da tela, mostrando mais mundo nas mais largas, e a amplia por
   * um número inteiro, para não deformar os pixels. Até `MAX_ZOOM`, ele cobre a tela.
   */
  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    const worldWidth = (WORLD.height * clientWidth) / clientHeight;
    const sceneWidth = toArt(Math.min(WORLD.maxWidth, Math.max(WORLD.width, worldWidth)));
    this.viewWidth = sceneWidth * ART_SCALE;
    // Mudar o tamanho apaga as configurações do canvas.
    this.scene.canvas.width = sceneWidth;
    this.scene.imageSmoothingEnabled = false;

    const needed = Math.ceil((clientWidth * window.devicePixelRatio) / sceneWidth);
    const zoom = Math.min(MAX_ZOOM, Math.max(1, needed));
    this.canvas.width = sceneWidth * zoom;
    this.canvas.height = SCENE_HEIGHT * zoom;
    this.textScale = Math.min(MAX_TEXT_SCALE, Math.max(1, FULL_TEXT_HEIGHT / clientHeight));
    this.ctx.scale(zoom / ART_SCALE, zoom / ART_SCALE);
    this.ctx.imageSmoothingEnabled = false;

    // O quanto o recorte da câmera entra no jogo, em pixels do mundo.
    const safeLeft = parseFloat(getComputedStyle(this.canvas).getPropertyValue('--safe-left')) || 0;
    const covered = Math.max(0, safeLeft - this.canvas.getBoundingClientRect().left);
    this.hudLeft = 16 + ART_SCALE * toArt((covered * WORLD.height) / clientHeight);
  }

  private drawScenery(distance: number, time: number): void {
    const { sky, ruins, graveyard, torii, tree, ground } = this.images;
    // O céu fica parado e cobre a tela mais larga, para existir uma lua só.
    this.scene.drawImage(sky, Math.round((this.scene.canvas.width - sky.naturalWidth) / 2), 0);
    this.drawTiled(ruins, distance * PARALLAX.ruins, RUINS_Y);
    this.drawTiled(graveyard, distance * PARALLAX.graveyard, GROUND_Y - graveyard.naturalHeight);
    this.drawLandmark(torii, distance, LANDMARKS.toriiAt);
    this.drawLandmark(tree, distance, LANDMARKS.treeAt);
    this.drawPetals(distance, time);
    this.drawTiled(ground, distance, GROUND_Y);
  }

  /** Peça na beira do caminho: aparece em `at` e de novo a cada `spacing` pixels de arte. */
  private drawLandmark(image: HTMLImageElement, distance: number, at: number): void {
    const { spacing } = LANDMARKS;
    const start = wrap(at - toArt(distance), spacing) - spacing;
    for (let x = start; x < this.scene.canvas.width; x += spacing) {
      this.scene.drawImage(image, x, GROUND_Y - image.naturalHeight);
    }
  }

  /** Cada pétala tem posição e ritmo próprios, tirados do número dela. */
  private drawPetals(distance: number, time: number): void {
    const { count, wind, fall, colors } = PETALS;
    for (let i = 0; i < count; i++) {
      const pace = 1 + (i % 5) / 4;
      const drift = i * 97 - (distance / ART_SCALE) * PARALLAX.petals - time * wind * pace;
      const x = Math.floor(wrap(drift, this.scene.canvas.width));
      const y = Math.floor(wrap(i * 61 + time * fall * pace, GROUND_Y));
      this.scene.fillStyle = colors[i % colors.length] ?? colors[0];
      this.scene.fillRect(x, y, 1 + (i % 2), 1);
    }
  }

  /** Repete a imagem na horizontal, a cada `spacing` pixels de arte. */
  private drawTiled(
    image: HTMLImageElement,
    offset: number,
    y: number,
    spacing = image.naturalWidth,
  ): void {
    for (let x = -(toArt(offset) % spacing); x < this.scene.canvas.width; x += spacing) {
      this.scene.drawImage(image, x, y);
    }
  }

  private drawObstacles(game: Game, time: number, lag: number): void {
    for (const { kind, x } of game.obstacles) {
      const drawn = { kind, x: x + (game.speed + OBSTACLES[kind].ownSpeed) * lag };
      this.drawObstacle(this.scene, drawn, time, toArt(drawn.x), this.topOf(drawn));
    }
  }

  private topOf(obstacle: Obstacle): number {
    return GROUND_Y - toArt(obstacleAltitude(obstacle) + OBSTACLES[obstacle.kind].height);
  }

  private drawObstacle(
    ctx: CanvasRenderingContext2D,
    obstacle: Obstacle,
    time: number,
    left: number,
    top: number,
    isCut = false,
  ): void {
    const { kind } = obstacle;
    if (isEnemy(kind)) {
      this.enemies[kind].drawFrame(ctx, enemyFrame(kind, obstacle, time, isCut), left, top);
    } else if (kind === 'opossum') this.opossum.draw(ctx, time, left, top);
    else if (kind === 'eagle') this.eagle.draw(ctx, time, left, top);
    else if (kind === 'ghost') this.ghost.draw(ctx, time, left, top);
    else if (kind === 'spikes' || kind === 'arrow') ctx.drawImage(this.images[kind], left, top);
    else {
      const { crate } = this.images;
      const bottom = top + toArt(OBSTACLES[kind].height);
      for (let y = top; y < bottom; y += crate.naturalHeight) ctx.drawImage(crate, left, y);
    }
  }

  /** As duas metades do que a katana cortou, até saírem da tela. */
  private drawHalves(game: Game, lag: number): void {
    const { slash } = game;
    if (!slash) return;
    const t = Math.max(0, slash.elapsed - lag);
    const fall = (HALVES.gravity * t ** 2) / 2;
    const lowerY = Math.round(HALVES.drop * t + fall);
    const upperY = Math.round(fall - HALVES.rise * t);
    if (upperY > SCENE_HEIGHT) return;
    const travelled = Math.max(0, game.distance - slash.distance - game.speed * lag);

    for (const obstacle of slash.obstacles) {
      const { kind, x } = obstacle;
      const left = toArt(x - travelled);
      const top = this.topOf(obstacle);
      const { hitbox } = OBSTACLES[kind];
      const center = toArt(hitbox.offsetX + hitbox.width / 2);
      const width = toArt(OBSTACLES[kind].width);
      const height = toArt(OBSTACLES[kind].height);
      // Mudar o tamanho também limpa o rascunho.
      this.whole.canvas.width = width;
      this.whole.canvas.height = height;
      this.drawObstacle(this.whole, obstacle, 0, 0, 0, true);
      const push = Math.round(HALVES.push * t);
      // Coluna por coluna, para a borda do corte continuar em pixels inteiros.
      for (let column = 0; column < width; column++) {
        const middle = height / 2 + (column - center) * CUT_SLOPE;
        const cut = Math.round(Math.min(height, Math.max(0, middle)));
        this.drawColumn(column, 0, cut, left + column + push, top + upperY);
        this.drawColumn(column, cut, height - cut, left + column, top + cut + lowerY);
      }
    }
  }

  private drawColumn(column: number, from: number, height: number, x: number, y: number): void {
    if (height > 0) {
      this.scene.drawImage(this.whole.canvas, column, from, 1, height, x, y, 1, height);
    }
  }

  private drawGems(game: Game, time: number, lag: number): void {
    for (const { kind, x, altitude } of game.gems) {
      const sprite = this.gems[kind];
      const left = toArt(x + game.speed * lag);
      sprite.draw(this.scene, time, left, GROUND_Y - toArt(altitude) - sprite.height);
    }
  }

  private drawPlayer(game: Game, time: number, lag: number): void {
    const { altitude, previousAltitude } = game.player;
    const drawnAltitude = altitude + ((previousAltitude - altitude) * lag) / STEP;
    const { offsetX, height, footRoom } = PLAYER.sprite;
    const x = toArt(PLAYER.x + offsetX);
    const top = (feet: number): number => GROUND_Y - toArt(height - footRoom + feet);
    const y = top(drawnAltitude);
    if (game.player.onGround || game.phase === 'gameOver') this.jumpedAt = undefined;
    // Ao voltar a correr depois de qualquer outro movimento, troca o jeito de correr.
    const running = game.player.onGround && !game.isSlashing && game.phase !== 'gameOver';
    if (running && !this.wasRunning) this.runStyle = this.runStyle === 0 ? 1 : 0;
    this.wasRunning = running;
    if (game.phase === 'gameOver') {
      // A queda termina no chão, onde Ceci fica caída.
      const frame = Math.min(FALL_FRAMES - 1, Math.floor(game.sinceGameOver / FALL_FRAME));
      this.fall.drawFrame(this.scene, frame, x, top(Math.max(0, altitude)));
    } else if (game.isSlashing) {
      this.drawSlash(game, x, y);
    } else if (!game.player.onGround) {
      this.jumpedAt ??= time;
      this.jump.draw(this.scene, time - this.jumpedAt, x, y);
    } else {
      // Os passos seguem a distância, então Ceci corre mais rápido junto com o jogo.
      const runTime = game.phase === 'ready' ? time : game.distance / DIFFICULTY.initialSpeed;
      this.runs[this.runStyle].draw(this.scene, runTime, x, y);
    }
  }

  /** O golpe acompanha Ceci: se ela pula ou pousa no meio dele, a animação troca junto. */
  private drawSlash(game: Game, x: number, y: number): void {
    const { onGround } = game.player;
    const sprite = onGround ? this.slash : this.slashAir;
    const moving = (onGround ? SLASH_FRAMES.ground : SLASH_FRAMES.air) - 1;
    const progress = (game.slash?.elapsed ?? 0) / KATANA.slashDuration;
    const frame = game.isFrozen ? 0 : 1 + Math.min(moving - 1, Math.floor(progress * moving));
    sprite.drawFrame(this.scene, frame, x, y);
  }

  /** A katana do placar enche da empunhadura até a ponta e pisca quando fica pronta. */
  private drawCharge(game: Game, time: number): void {
    const isCharged = game.charge === 1;
    if (isCharged && !this.wasCharged && game.phase === 'playing') this.chargedAt = time;
    if (!isCharged) this.chargedAt = undefined;
    this.wasCharged = isCharged;

    const { katana } = this;
    const x = toArt(this.hudLeft);
    const y = toArt(this.scoreLayout().katanaTop);
    const glowing = this.chargedAt === undefined ? Infinity : time - this.chargedAt;
    if (glowing < GLOW.duration && Math.floor(glowing / GLOW.blink) % 2 === 0) {
      katana.drawFrame(this.scene, ICON.glow, x, y);
      return;
    }
    katana.drawFrame(this.scene, ICON.empty, x, y);
    const filled = Math.floor(katana.width * game.charge);
    if (filled === 0) return;
    const { height } = katana;
    const top = ICON.full * height;
    this.scene.drawImage(this.images.katana, 0, top, filled, height, x, y, filled, height);
  }

  /** Alturas do placar. Tudo desce junto quando o texto aumenta. */
  private scoreLayout() {
    const scoreY = 18 + 14 * this.textScale;
    const bestY = scoreY + 14 + 10 * this.textScale;
    const katanaTop = bestY + 10;
    const gemsTop = katanaTop + this.katana.height * ART_SCALE + 8;
    return { scoreY, bestY, katanaTop, gemsTop };
  }

  private drawScore(game: Game): void {
    const { ctx, textScale, texts } = this;
    const { scoreY, bestY, gemsTop } = this.scoreLayout();
    const best = `${texts.best} ${pad(game.best)}`;
    if (game.phase === 'ready') {
      // Antes da partida, só interessa o recorde de quem já tem um.
      if (game.best > 0) drawText(ctx, best, this.hudLeft, scoreY, 10 * textScale, 'left');
      return;
    }
    drawText(
      ctx,
      `${texts.score} ${pad(game.score)}`,
      this.hudLeft,
      scoreY,
      14 * textScale,
      'left',
    );
    drawText(ctx, best, this.hudLeft, bestY, 10 * textScale, 'left');
    if (game.gemCount > 0) {
      const middle = gemsTop + 13 + 6 * textScale;
      drawText(ctx, String(game.gemCount), this.hudLeft + 38, middle, 12 * textScale, 'left');
    }
  }

  /** Os pontos de cada corte e gema, subindo de onde foram ganhos. */
  private drawGains(game: Game, lag: number): void {
    const ground = WORLD.height - WORLD.groundHeight;
    for (const { points, x, altitude, elapsed } of game.gains) {
      const y = ground - altitude + GAIN.rise * Math.min(lag, elapsed);
      drawText(this.ctx, `+${points}`, x, y, 16 * this.textScale, 'center');
    }
  }

  private drawMessage(game: Game): void {
    const { ctx, textScale, viewWidth } = this;
    const center = viewWidth / 2;
    if (game.phase === 'resuming') {
      // Sem escurecer, para a pessoa se localizar antes de voltar.
      drawText(ctx, String(Math.ceil(game.countdown)), center, 300, 72, 'center');
      return;
    }
    if (game.phase === 'ready') {
      shade(ctx, viewWidth);
      this.drawLogo(ctx, center, START.logoTop);
      const text = this.texts.ready(isTouchDevice());
      drawText(ctx, text, center, START.textY, 14 * textScale, 'center');
      return;
    }
    const message = messageFor(game, this.texts);
    if (!message) return;
    shade(ctx, viewWidth);
    const [title, ...lines] = message;
    // Com letras maiores, o bloco começa mais acima para não encostar no botão do fim.
    const titleY = 250 - (textScale - 1) * 100;
    const size = 14 * textScale;
    // Na fonte do jogo, cada letra ocupa um quadrado do tamanho dela.
    const maxChars = Math.floor((viewWidth - 40) / size);
    drawText(ctx, title, center, titleY, 36 * textScale, 'center');
    lines
      .flatMap((line) => wrapText(line, maxChars))
      .forEach((line, i) => {
        const y = titleY + 24 + 36 * textScale + i * (24 + 12 * textScale);
        drawText(ctx, line, center, y, size, 'center');
      });
  }
}

/** Escurece a cena para destacar o texto. */
function shade(ctx: CanvasRenderingContext2D, width: number): void {
  ctx.fillStyle = 'rgb(0 0 0 / 50%)';
  ctx.fillRect(0, 0, width, WORLD.height);
}

function pad(points: number): string {
  return String(points).padStart(4, '0');
}

function messageFor(game: Game, texts: Texts): Message | undefined {
  const isTouch = isTouchDevice();
  switch (game.phase) {
    case 'paused':
      return texts.paused(isTouch);
    case 'gameOver':
      // Espera a animação de derrota aparecer antes de cobrir a tela.
      if (!game.canRestart) return undefined;
      return [
        texts.gameOver,
        texts.points(game.score),
        texts.gems(game.gemCount),
        game.isNewBest ? texts.newBest : `${texts.best}: ${game.best}`,
        texts.tryAgain(isTouch),
      ];
    case 'ready':
    case 'playing':
    case 'resuming':
      return undefined;
  }
}
