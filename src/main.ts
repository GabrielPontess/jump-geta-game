import '@fontsource/press-start-2p/latin-400.css';
import { version } from '../package.json';
import { POINTS_PER_SECOND, RANKING_URL, STEP } from './config';
import { Game, type GameEvent } from './core/game';
import { imageAssets, type Images } from './engine/assets';
import { GameAudio } from './engine/audio';
import {
  canGoFullscreen,
  isFullscreen,
  onScreenChange,
  toggleFullscreen,
} from './engine/fullscreen';
import { GuidePanel } from './engine/guide-panel';
import { listenInput } from './engine/input';
import { InstallPanel } from './engine/install-panel';
import { Loader } from './engine/loader';
import { showLoading } from './engine/loading-screen';
import { startLoop } from './engine/loop';
import { MatchPanels } from './engine/match-panels';
import { Ranking } from './engine/ranking';
import { RankingPanel } from './engine/ranking-panel';
import { shareImage, toImageFile } from './engine/share';
import {
  loadBest,
  loadLanguage,
  loadMuted,
  saveBest,
  saveLanguage,
  saveMuted,
} from './engine/storage';
import { Updates } from './engine/updates';
import { Renderer } from './render/renderer';
import { FONT } from './render/text';
import { TEXTS, type Language } from './texts';

function element<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`Elemento #${id} não encontrado.`);
  return found;
}

const stage = element('stage', HTMLElement);
const canvas = element('game', HTMLCanvasElement);
const muteButton = element('mute', HTMLButtonElement);
const pauseMuteButton = element('pause-mute', HTMLButtonElement);
const shareButton = element('share', HTMLButtonElement);
const guideButton = element('guide-open', HTMLButtonElement);
const rankingButton = element('ranking-open', HTMLButtonElement);
const installButton = element('install-open', HTMLButtonElement);
const bestPlaque = element('best', HTMLElement);
const fullscreenButton = element('fullscreen', HTMLButtonElement);
const updateButton = element('update', HTMLButtonElement);
const languages = element('languages', HTMLElement);
const versionLink = element('version', HTMLAnchorElement);
const status = element('status', HTMLElement);
const loadingScreen = element('loading', HTMLElement);
const loading = {
  bar: element('loading-bar', HTMLElement),
  percent: element('loading-percent', HTMLElement),
  text: element('loading-text', HTMLElement),
  tip: element('loading-tip', HTMLElement),
  retry: element('loading-retry', HTMLButtonElement),
  skip: element('loading-skip', HTMLButtonElement),
};

let language = loadLanguage();
let texts = TEXTS[language];

const rankingPanel = new RankingPanel(
  {
    status,
    open: rankingButton,
    result: element('ranking-result', HTMLButtonElement),
    dialog: element('ranking', HTMLDialogElement),
    title: element('ranking-title', HTMLElement),
    message: element('ranking-message', HTMLElement),
    form: element('ranking-form', HTMLFormElement),
    label: element('ranking-label', HTMLElement),
    nick: element('ranking-nick', HTMLInputElement),
    save: element('ranking-save', HTMLButtonElement),
    list: element('ranking-list', HTMLElement),
    change: element('ranking-change', HTMLButtonElement),
    close: element('ranking-close', HTMLButtonElement),
  },
  new Ranking(import.meta.env.DEV ? 'http://localhost:8787' : RANKING_URL),
  texts.ranking,
);

const installPanel = new InstallPanel(
  {
    open: installButton,
    dialog: element('install', HTMLDialogElement),
    title: element('install-title', HTMLElement),
    steps: element('install-steps', HTMLElement),
    warning: element('install-warning', HTMLElement),
    close: element('install-close', HTMLButtonElement),
  },
  texts.install,
);

/** Textos fixos da página. Já valem durante o carregamento. */
function showPageTexts(): void {
  document.documentElement.lang = texts.locale;
  canvas.setAttribute('aria-label', texts.canvas);
  languages.setAttribute('aria-label', texts.language);
  updateButton.textContent = texts.update.button;
  versionLink.textContent = `v${version}`;
  versionLink.setAttribute('aria-label', `v${version}, ${texts.changes}`);
}

/**
 * Só no computador de quem desenvolve: `?pontos=2500` começa a partida com esses pontos, para
 * testar um marco. Essa partida não vale recorde nem ranking.
 */
const testScore = import.meta.env.DEV
  ? Math.max(0, Number(new URLSearchParams(location.search).get('pontos')) || 0)
  : 0;

/** Tempo máximo de espera pela fonte, em ms. Se chegar depois, o próximo quadro já a usa. */
const FONT_PATIENCE = 5000;

async function main(): Promise<void> {
  let muted = loadMuted();
  showPageTexts();
  const audio = new GameAudio(muted, language);
  const images: Partial<Images> = {};
  // Se a fonte falhar, o canvas usa a monospace do sistema.
  const font = Promise.race([
    document.fonts.load(`16px ${FONT}`).catch(() => []),
    new Promise((resolve) => setTimeout(resolve, FONT_PATIENCE)),
  ]);
  const assets = [...imageAssets(images), ...audio.assets()];
  await showLoading(loading, texts.loading, (onChange) => new Loader(assets, onChange));
  await font;

  const game = new Game({ best: loadBest(), headStart: testScore / POINTS_PER_SECOND });
  const keepBest = (): void => {
    if (testScore === 0) saveBest(game.best);
  };
  const renderer = new Renderer(canvas, images as Images, texts);
  const guidePanel = new GuidePanel(
    {
      open: guideButton,
      dialog: element('guide', HTMLDialogElement),
      title: element('guide-title', HTMLElement),
      content: element('guide-content', HTMLElement),
      close: element('guide-close', HTMLButtonElement),
    },
    (icon) => renderer.portrait(icon),
    texts.guide,
  );
  let time = 0;

  const muteButtons = [muteButton, pauseMuteButton];
  const showMuted = (): void => {
    for (const button of muteButtons) {
      button.textContent = muted ? texts.sound.off : texts.sound.on;
      button.setAttribute('aria-pressed', String(muted));
    }
  };
  const toggleMute = (): void => {
    muted = !muted;
    audio.setMuted(muted);
    saveMuted(muted);
    showMuted();
  };

  const showFullscreen = (): void => {
    const { enter, exit } = texts.fullscreen;
    fullscreenButton.textContent = isFullscreen() ? exit : enter;
  };

  /** Escreve o recorde na plaquinha do início. */
  const showBest = (): void => {
    const points = document.createElement('strong');
    points.textContent = String(game.best);
    bestPlaque.replaceChildren(`${texts.best} `, points);
  };

  const languageButtons = [...languages.querySelectorAll('button')];
  /** O que o jogo desenha na tela vem do `renderer`. O resto da página muda aqui. */
  const showLanguage = (): void => {
    showPageTexts();
    showMuted();
    showFullscreen();
    showBest();
    guidePanel.setTexts(texts.guide);
    matchPanels.setTexts(texts);
    rankingPanel.setTexts(texts.ranking);
    installPanel.setTexts(texts.install);
    for (const button of languageButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.language === language));
    }
  };
  const setLanguage = (chosen: Language): void => {
    language = chosen;
    texts = TEXTS[chosen];
    renderer.texts = texts;
    audio.setLanguage(chosen);
    saveLanguage(chosen);
    showLanguage();
  };
  for (const button of languageButtons) {
    button.addEventListener('click', (event) => {
      setLanguage(button.dataset.language === 'en' ? 'en' : 'pt');
      // Depois de um clique com o mouse, devolve o espaço para o pulo.
      if (event.detail > 0) button.blur();
    });
  }

  /** Cena do momento da batida, desenhada na derrota. */
  let resultCanvas: HTMLCanvasElement | undefined;
  /** Fica pronto antes do clique: o Safari pode barrar o menu que demora a abrir. */
  let resultFile: File | undefined;
  const prepareResult = async (scene: HTMLCanvasElement): Promise<void> => {
    resultCanvas = scene;
    resultFile = undefined;
    const file = await toImageFile(scene);
    // Se demorou, a pessoa já pode ter perdido outra partida.
    if (resultCanvas === scene) resultFile = file;
  };
  /** O botão só aparece com a imagem pronta. O lugar dele fica guardado, e nada pula no painel. */
  const updateShareButton = (): void => {
    const isReady = game.canRestart && resultFile !== undefined;
    if (shareButton.disabled && isReady) shareButton.textContent = texts.share.button;
    shareButton.disabled = !isReady;
  };
  const shareResult = async (): Promise<void> => {
    if (!resultFile) return;
    const outcome = await shareImage(resultFile, texts.share.message(game.score));
    if (outcome === 'saved') shareButton.textContent = texts.share.saved;
  };

  const updates = new Updates();
  /** Trocar de versão recarrega a página, e isso nunca pode custar uma partida. */
  const checkUpdates = (): void => {
    const isIdle = (game.phase === 'ready' || game.canRestart) && !rankingPanel.isWaiting;
    if (isIdle && updates.needsReload) updates.reload();
    const canUpdate = isIdle && updates.isAvailable;
    if (updateButton.hidden && canUpdate) status.textContent = texts.update.available;
    updateButton.hidden = !canUpdate;
  };

  const reactions: Record<GameEvent, () => void> = {
    started: () => {
      rankingPanel.startMatch();
      audio.playMusic();
      void audio.playVoiceWhenReady('started', () => game.phase === 'playing');
      status.textContent = texts.status.started;
    },
    resumed: () => {
      audio.playMusic();
      audio.playVoice('resumed');
      status.textContent = texts.status.resumed;
    },
    jumped: () => {
      audio.playVoice('jumped');
    },
    doubleJumped: () => {
      audio.playVoice('doubleJumped');
    },
    gemCollected: () => {
      audio.playMelody('gem');
    },
    goldCollected: () => {
      audio.playMelody('gold');
      audio.playVoice('goldCollected');
    },
    recordBeaten: () => {
      audio.playVoice('recordBeaten');
    },
    slashed: () => {
      audio.playSlash();
      audio.playVoice('slashed');
      status.textContent = texts.status.slashed;
    },
    charged: () => {
      audio.playMelody('charged');
      audio.playVoice('charged');
      status.textContent = texts.status.charged;
    },
    died: () => {
      audio.playDefeat();
      keepBest();
      if (testScore === 0) void rankingPanel.finishMatch(game.score);
      void prepareResult(renderer.drawResult(game, time));
      status.textContent = texts.status.died(game.score, game.best);
    },
  };
  const react = (events: GameEvent[]): void => {
    for (const event of events) reactions[event]();
    stage.dataset.phase = game.phase;
    const isStart = game.phase === 'ready';
    for (const item of [languages, versionLink, guideButton, rankingButton]) item.hidden = !isStart;
    installButton.hidden = !isStart || !installPanel.isAvailable;
    // Só para quem já tem um.
    bestPlaque.hidden = !isStart || game.best === 0;
    // Na pausa, o som fica dentro do painel.
    muteButton.hidden = game.phase === 'paused';
    updateShareButton();
    // No instante em que daria para recomeçar, para ninguém passar pelo pedido sem ver.
    if (matchPanels.update(game)) rankingPanel.askNick();
    checkUpdates();
  };

  const pause = (): void => {
    game.pause();
    audio.pauseMusic();
    audio.stopVoice();
    // A pessoa pode fechar a aba sem voltar para a partida.
    keepBest();
    if (game.phase === 'paused') status.textContent = texts.status.paused;
    react([]);
  };

  const matchPanels = new MatchPanels(
    {
      pause: element('pause', HTMLElement),
      pauseTitle: element('pause-title', HTMLElement),
      resume: element('resume', HTMLButtonElement),
      restart: element('restart', HTMLButtonElement),
      quit: element('quit', HTMLButtonElement),
      over: element('over', HTMLElement),
      overTitle: element('over-title', HTMLElement),
      score: element('over-score', HTMLElement),
      best: element('over-best', HTMLElement),
      gems: element('over-gems', HTMLElement),
      again: element('again', HTMLButtonElement),
    },
    {
      press: () => {
        react(game.press());
      },
      restart: () => {
        // Partida nova, trilha do começo.
        audio.stopMusic();
        react(game.restart());
      },
      quit: () => {
        audio.stopMusic();
        game.quit();
        showBest();
        status.textContent = texts.status.quit;
        react([]);
      },
    },
    texts,
  );

  const skipElapsed = startLoop(
    STEP,
    () => {
      if (game.phase !== 'paused' && game.phase !== 'resuming') time += STEP;
      react(game.update(STEP));
    },
    (lag) => {
      renderer.draw(game, time, lag);
    },
  );

  listenInput({
    press: () => {
      // A primeira partida espera o som abrir, para a trava ficar na tela inicial.
      if (!audio.isOpen) return false;
      react(game.press());
      return true;
    },
    toggleMute,
    gesture: () => {
      const isFirst = !audio.isOpen;
      audio.unlock();
      if (isFirst) skipElapsed();
    },
    togglePause: () => {
      if (game.phase === 'paused') react(game.press());
      else pause();
    },
    blur: pause,
  });
  for (const button of muteButtons) {
    button.addEventListener('click', (event) => {
      toggleMute();
      // Depois de um clique com o mouse, devolve o espaço para o pulo.
      if (event.detail > 0) button.blur();
    });
  }

  shareButton.addEventListener('click', (event) => {
    void shareResult();
    if (event.detail > 0) shareButton.blur();
  });

  updateButton.addEventListener('click', () => {
    updates.apply();
  });

  fullscreenButton.hidden = !canGoFullscreen();
  fullscreenButton.addEventListener('click', () => {
    // Se o navegador recusar, o jogo segue como estava.
    toggleFullscreen().catch(() => undefined);
    fullscreenButton.blur();
  });
  onScreenChange(() => {
    showFullscreen();
    pause();
  });

  showLanguage();
  loadingScreen.remove();
  react([]);
}

main().catch((error: unknown) => {
  console.error(error);
  // A tela de carregamento volta, caso o erro venha depois dela.
  stage.append(loadingScreen);
  loading.text.textContent = texts.loading.broken;
  loading.skip.hidden = true;
  loading.tip.hidden = true;
  loading.retry.textContent = texts.loading.retry;
  loading.retry.hidden = false;
  loading.retry.onclick = () => {
    location.reload();
  };
});
